-- BitMart — RLS policy verification
--
-- Run against a project with the migrations applied. Each block asserts that a
-- role can (or cannot) see or change rows it has no business touching.
--
-- Usage: paste into the Supabase SQL editor, or run with psql using the
-- connection string from `supabase status`.
--
-- IMPORTANT: the role impersonation must happen at the TOP LEVEL of the
-- transaction. `set_config('role', ...)` inside a PL/pgSQL function does not
-- take effect for the duration of that function, so every impersonation
-- below is a bare statement, not part of a `do $$ ... $$` block.

begin;

-- ═══════════════════════════════════════════════════════════════
-- Helper
-- ═══════════════════════════════════════════════════════════════

-- Creating auth users from SQL is not supported directly. The test inserts
-- profiles with fixed ids and impersonates them by setting the JWT claims
-- and the database role at the top level.
--
-- Both claim settings are needed:
--   * `request.jwt.claims` is the JSON blob that `auth.jwt()` and
--     `auth.role()` read;
--   * `request.jwt.claim.sub` is the individual setting that `auth.uid()`
--     reads. Setting only the blob leaves `auth.uid()` NULL, and every
--     ownership predicate would then evaluate to NULL rather than true.

create or replace function pg_temp.set_user(uuid)
returns void
language plpgsql
as $$
begin
  perform set_config('request.jwt.claims', json_build_object('sub', user_id)::text, true);
  perform set_config('request.jwt.claim.sub', user_id::text, true);
  perform set_config('request.jwt.claim.role', 'authenticated', true);
end;
$$;

insert into public.profiles (id, email, full_name, role)
values
  ('aaaaaaaa-0000-4000-8000-000000000001', 'seller@test.local', 'Test Seller', 'student'),
  ('aaaaaaaa-0000-4000-8000-000000000002', 'buyer@test.local', 'Test Buyer', 'student'),
  ('aaaaaaaa-0000-4000-8000-000000000003', 'other@test.local', 'Other Buyer', 'student')
on conflict (id) do nothing;

insert into public.listings (id, seller_id, title, description, category, condition, price_cents, pickup_area)
values
  ('bbbbbbbb-0000-4000-8000-000000000001', 'aaaaaaaa-0000-4000-8000-000000000001', 'Test Table', 'A sturdy test table for policy checks.', 'Furniture', 'Good', 100000, 'Library')
on conflict (id) do nothing;

-- ═══════════════════════════════════════════════════════════════
-- 1. A buyer can request an item they did not sell
-- ═══════════════════════════════════════════════════════════════

select pg_temp.set_user('aaaaaaaa-0000-4000-8000-000000000002');
set local role authenticated;

insert into public.inquiries (listing_id, buyer_id)
values (
  'bbbbbbbb-0000-4000-8000-000000000001',
  'aaaaaaaa-0000-4000-8000-000000000002'
);

select case
  when count(*) = 1 then 'PASS: buyer can create an inquiry'
  else 'FAIL: buyer could not create an inquiry'
end as result
from public.inquiries
where buyer_id = 'aaaaaaaa-0000-4000-8000-000000000002';

-- The seller id must be derived from the listing, never from the client.
select case
  when count(*) = 1 then 'PASS: seller_id was derived from the listing'
  else 'FAIL: seller_id does not match the listing owner'
end as result
from public.inquiries
where seller_id = 'aaaaaaaa-0000-4000-8000-000000000001';

-- ═══════════════════════════════════════════════════════════════
-- 2. A buyer cannot request an item twice
-- ═══════════════════════════════════════════════════════════════

do $$
begin
  begin
    insert into public.inquiries (listing_id, buyer_id)
    values (
      'bbbbbbbb-0000-4000-8000-000000000001',
      'aaaaaaaa-0000-4000-8000-000000000002'
    );
    raise exception 'FAIL: duplicate inquiry was allowed';
  exception when unique_violation then
    raise notice 'PASS: duplicate inquiry was blocked';
  end;
end
$$;

-- ═══════════════════════════════════════════════════════════════
-- 3. A third party cannot read someone else's inquiry
-- ═══════════════════════════════════════════════════════════════

select pg_temp.set_user('aaaaaaaa-0000-4000-8000-000000000003');
set local role authenticated;

select case
  when count(*) = 0 then 'PASS: outsider cannot read another thread'
  else 'FAIL: outsider read a thread they are not part of'
end as result
from public.inquiries;

-- ═══════════════════════════════════════════════════════════════
-- 4. An outsider cannot post a message into the thread
-- ═══════════════════════════════════════════════════════════════

do $$
declare
  inquiry_row public.inquiries;
begin
  -- Find the inquiry using a privileged read (the helper function runs as
  -- the invoker, so this block reads with the outsider's rights and finds
  -- nothing — which is itself the point).
  select * into inquiry_row
  from public.inquiries
  limit 1;

  if inquiry_row.id is null then
    raise notice 'PASS: outsider cannot see the thread to post into';
    return;
  end if;

  begin
    insert into public.messages (inquiry_id, author_id, category, body)
    values (inquiry_row.id, 'aaaaaaaa-0000-4000-8000-000000000003', 'other', 'Let me in.');
    raise exception 'FAIL: outsider posted a message';
  exception when others then
    if sqlerrm like 'FAIL%' then raise; end if;
    raise notice 'PASS: outsider was blocked from posting (SQLSTATE %)', sqlstate;
  end;
end
$$;

-- ═══════════════════════════════════════════════════════════════
-- 5. The buyer cannot post a message over 300 characters
-- ═══════════════════════════════════════════════════════════════

select pg_temp.set_user('aaaaaaaa-0000-4000-8000-000000000002');
set local role authenticated;

do $$
declare
  inquiry_row public.inquiries;
begin
  select * into inquiry_row
  from public.inquiries
  where buyer_id = 'aaaaaaaa-0000-4000-8000-000000000002'
  limit 1;

  if inquiry_row.id is null then
    raise notice 'FAIL: could not read own thread';
    return;
  end if;

  begin
    insert into public.messages (inquiry_id, author_id, category, body)
    values (inquiry_row.id, 'aaaaaaaa-0000-4000-8000-000000000002', 'other', repeat('x', 301));
    raise exception 'FAIL: over-length message was accepted';
  exception when check_violation then
    raise notice 'PASS: over-length message was blocked by CHECK constraint';
  end;
end
$$;

-- ═══════════════════════════════════════════════════════════════
-- 6. Only one locked inquiry per listing (partial unique index)
-- ═══════════════════════════════════════════════════════════════

do $$
declare
  inquiry_row public.inquiries;
begin
  select * into inquiry_row
  from public.inquiries
  where buyer_id = 'aaaaaaaa-0000-4000-8000-000000000002'
  limit 1;

  update public.inquiries set status = 'locked'
  where id = inquiry_row.id;

  begin
    insert into public.inquiries (listing_id, buyer_id, status)
    values (
      'bbbbbbbb-0000-4000-8000-000000000001',
      'aaaaaaaa-0000-4000-8000-000000000003',
      'locked'
    );
    raise exception 'FAIL: a second locked inquiry was allowed';
  exception when unique_violation then
    raise notice 'PASS: a second locked inquiry was blocked';
  end;
end
$$;

-- ═══════════════════════════════════════════════════════════════
-- 7. A buyer cannot change their own inquiry status (no self-locking)
-- ═══════════════════════════════════════════════════════════════

select pg_temp.set_user('aaaaaaaa-0000-4000-8000-000000000002');
set local role authenticated;

do $$
begin
  update public.inquiries set status = 'locked'
  where buyer_id = 'aaaaaaaa-0000-4000-8000-000000000002';
  raise exception 'FAIL: buyer changed inquiry status';
exception when insufficient_privilege then
  raise notice 'PASS: buyer could not change inquiry status';
end
$$;

-- ═══════════════════════════════════════════════════════════════
-- 8. A buyer cannot hard-delete the seller's listing
--
-- Listings are soft-deleted only (`status = 'hidden'`). The DELETE grant
-- is revoked, so a hard DELETE must fail outright.
-- ═══════════════════════════════════════════════════════════════

do $$
begin
  delete from public.listings
  where id = 'bbbbbbbb-0000-4000-8000-000000000001';
  raise exception 'FAIL: a listing was hard-deleted';
exception when insufficient_privilege then
  raise notice 'PASS: listings cannot be hard-deleted';
end
$$;

-- ═══════════════════════════════════════════════════════════════
-- 9. A buyer cannot change their own role to admin
-- ═══════════════════════════════════════════════════════════════

do $$
begin
  update public.profiles set role = 'admin'
  where id = 'aaaaaaaa-0000-4000-8000-000000000002';
  raise exception 'FAIL: buyer escalated their own role';
exception when check_violation or insufficient_privilege or undefined_column then
  raise notice 'PASS: buyer could not escalate their own role';
end
$$;

-- ═══════════════════════════════════════════════════════════════
-- 10. The admin allowlist is not readable by a signed-in user
-- ═══════════════════════════════════════════════════════════════

do $$
begin
  perform 1 from public.admin_emails;
  raise exception 'FAIL: a signed-in user could read the admin allowlist';
exception when insufficient_privilege then
  raise notice 'PASS: the admin allowlist is not readable by signed-in users';
end
$$;

-- ═══════════════════════════════════════════════════════════════
-- 11. A user cannot sync another account's admin role
--
-- `set_admin_role` is callable by any signed-in user so they can sync
-- their OWN role, but it must refuse to act on somebody else's account.
-- ═══════════════════════════════════════════════════════════════

select pg_temp.set_user('aaaaaaaa-0000-4000-8000-000000000002');
set local role authenticated;

do $$
begin
  perform public.set_admin_role('aaaaaaaa-0000-4000-8000-000000000003');
  raise exception 'FAIL: a buyer synced another account''s role';
exception when insufficient_privilege then
  raise notice 'PASS: a user cannot sync another account''s role';
end
$$;

-- ═══════════════════════════════════════════════════════════════
-- 12. An illegal status transition is rejected
-- ═══════════════════════════════════════════════════════════════

select pg_temp.set_user('aaaaaaaa-0000-4000-8000-000000000001');
set local role authenticated;

do $$
begin
  -- active -> sold directly is not a legal transition.
  update public.listings set status = 'sold'
  where id = 'bbbbbbbb-0000-4000-8000-000000000001';
  raise exception 'FAIL: an illegal listing transition was allowed';
exception when check_violation then
  raise notice 'PASS: an illegal listing transition was blocked by the trigger';
end
$$;

-- ═══════════════════════════════════════════════════════════════
-- 13. A locked listing must name the buyer it is reserved for
-- ═══════════════════════════════════════════════════════════════

do $$
begin
  update public.listings set status = 'locked'
  where id = 'bbbbbbbb-0000-4000-8000-000000000001';
  raise exception 'FAIL: a listing was locked without a buyer';
exception when check_violation then
  raise notice 'PASS: locking without a buyer was blocked by the trigger';
end
$$;

-- ═══════════════════════════════════════════════════════════════
-- 14. A sold listing cannot be hidden
-- ═══════════════════════════════════════════════════════════════

do $$
begin
  update public.listings set status = 'sold'
  where id = 'bbbbbbbb-0000-4000-8000-000000000001';
exception when others then
  null; -- the direct active -> sold transition is illegal; use the RPC
end
$$;

-- Mark it sold through the proper path, then try to hide it.
select pg_temp.set_user('aaaaaaaa-0000-4000-8000-000000000001');
set local role authenticated;

do $$
declare
  inquiry_row public.inquiries;
begin
  select * into inquiry_row
  from public.inquiries
  where listing_id = 'bbbbbbbb-0000-4000-8000-000000000001'
  limit 1;

  if inquiry_row.id is null then
    raise notice 'SKIP: no inquiry to close';
    return;
  end if;

  -- Reserve the listing for the buyer, then close the thread as sold.
  update public.listings set status = 'locked', locked_to = inquiry_row.buyer_id
  where id = inquiry_row.listing_id;

  update public.inquiries set status = 'locked'
  where id = inquiry_row.id;

  perform public.close_inquiry(inquiry_row.id, 'sold');

  raise notice 'PASS: the listing was marked sold through close_inquiry';

  -- A sold listing must not be hideable.
  begin
    update public.listings set status = 'hidden'
    where id = inquiry_row.listing_id;
    raise exception 'FAIL: a sold listing was hidden';
  exception when check_violation then
    raise notice 'PASS: a sold listing cannot be hidden';
  end;
end
$$;

-- ═══════════════════════════════════════════════════════════════
-- 15. A conversation must start as open
-- ═══════════════════════════════════════════════════════════════

select pg_temp.set_user('aaaaaaaa-0000-4000-8000-000000000003');
set local role authenticated;

do $$
begin
  insert into public.inquiries (listing_id, buyer_id, status, closed_reason)
  values (
    'bbbbbbbb-0000-4000-8000-000000000001',
    'aaaaaaaa-0000-4000-8000-000000000003',
    'closed',
    'sold'
  );
  raise exception 'FAIL: a conversation was created already closed';
exception when check_violation then
  raise notice 'PASS: a conversation must start as open';
end
$$;

-- ═══════════════════════════════════════════════════════════════
-- 16. An item cannot be sold through a thread that does not hold the
--     reservation
--
-- Buyer A and Buyer B both request the same item. The seller reserves it
-- for buyer A. Closing buyer B's thread as "sold" must fail — the item
-- belongs to buyer A's reservation.
-- ═══════════════════════════════════════════════════════════════

select pg_temp.set_user('aaaaaaaa-0000-4000-8000-000000000002');
set local role authenticated;

insert into public.inquiries (listing_id, buyer_id)
values (
  'bbbbbbbb-0000-4000-8000-000000000001',
  'aaaaaaaa-0000-4000-8000-000000000003'
);

select pg_temp.set_user('aaaaaaaa-0000-4000-8000-000000000001');
set local role authenticated;

do $$
declare
  inquiry_a public.inquiries;
  inquiry_b public.inquiries;
begin
  select * into inquiry_a from public.inquiries
  where buyer_id = 'aaaaaaaa-0000-4000-8000-000000000002' limit 1;
  select * into inquiry_b from public.inquiries
  where buyer_id = 'aaaaaaaa-0000-4000-8000-000000000003' limit 1;

  -- Reserve the item for buyer A.
  update public.inquiries set status = 'locked' where id = inquiry_a.id;
  update public.listings set status = 'locked', locked_to = inquiry_a.buyer_id
  where id = inquiry_a.listing_id;

  -- Buyer B's thread is still open and must not be closable as "sold".
  begin
    perform public.close_inquiry(inquiry_b.id, 'sold');
    raise exception 'FAIL: an item was sold through the wrong buyer''s thread';
  exception when check_violation then
    raise notice 'PASS: an item cannot be sold through a thread without the reservation';
  end;
end
$$;

rollback;
