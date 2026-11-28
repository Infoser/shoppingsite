-- BitMart — RLS policy verification
--
-- Run against a project with the migrations applied. Each block asserts that a
-- role can (or cannot) see or change rows it has no business touching.
--
-- Usage: paste into the Supabase SQL editor, or run with psql using the
-- connection string from `supabase status`.

-- ═══════════════════════════════════════════════════════════════
-- Helper: create two throwaway users + profiles
-- ═══════════════════════════════════════════════════════════════

-- Note: creating auth users from SQL is not supported directly. Insert test
-- profiles with fixed ids and use `set local role authenticated` +
-- `request.jwt.claims` to impersonate them.

begin;

create or replace function pg_temp.set_user(uuid)
returns void
language plpgsql
as $$
begin
  perform set_config('request.jwt.claims', json_build_object('sub', user_id)::text, true);
  perform set_config('role', 'authenticated', true);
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

insert into public.inquiries (listing_id, buyer_id, seller_id)
values (
  'bbbbbbbb-0000-4000-8000-000000000001',
  'aaaaaaaa-0000-4000-8000-000000000002',
  'aaaaaaaa-0000-4000-8000-000000000001'
);

select case
  when count(*) = 1 then 'PASS: buyer can create an inquiry'
  else 'FAIL: buyer could not create an inquiry'
end as result
from public.inquiries
where buyer_id = 'aaaaaaaa-0000-4000-8000-000000000002';

-- ═══════════════════════════════════════════════════════════════
-- 2. A buyer cannot request an item twice
-- ═══════════════════════════════════════════════════════════════

do $$
begin
  begin
    insert into public.inquiries (listing_id, buyer_id, seller_id)
    values (
      'bbbbbbbb-0000-4000-8000-000000000001',
      'aaaaaaaa-0000-4000-8000-000000000002',
      'aaaaaaaa-0000-4000-8000-000000000001'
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
  inserted integer;
begin
  insert into public.messages (inquiry_id, author_id, category, body)
  select id, 'aaaaaaaa-0000-4000-8000-000000000003', 'other', 'Let me in.'
  from public.inquiries
  limit 1;

  inserted := 1;
  raise exception 'FAIL: outsider posted a message (rows: %)', inserted;
exception when others then
  if sqlerrm like 'FAIL%' then raise; end if;
  raise notice 'PASS: outsider was blocked from posting (SQLSTATE %)', sqlstate;
end
$$;

-- ═══════════════════════════════════════════════════════════════
-- 5. The buyer cannot post a message over 300 characters
-- ═══════════════════════════════════════════════════════════════

select pg_temp.set_user('aaaaaaaa-0000-4000-8000-000000000002');

do $$
begin
  insert into public.messages (inquiry_id, author_id, category, body)
  select id, 'aaaaaaaa-0000-4000-8000-000000000002', 'other', repeat('x', 301)
  from public.inquiries
  limit 1;
  raise exception 'FAIL: over-length message was accepted';
exception when check_violation then
  raise notice 'PASS: over-length message was blocked by CHECK constraint';
end
$$;

-- ═══════════════════════════════════════════════════════════════
-- 6. Only one locked inquiry per listing (partial unique index)
-- ═══════════════════════════════════════════════════════════════

do $$
begin
  update public.inquiries set status = 'locked'
  where id = (select id from public.inquiries limit 1);

  insert into public.inquiries (listing_id, buyer_id, seller_id, status)
  values (
    'bbbbbbbb-0000-4000-8000-000000000001',
    'aaaaaaaa-0000-4000-8000-000000000003',
    'aaaaaaaa-0000-4000-8000-000000000001',
    'locked'
  );
  raise exception 'FAIL: a second locked inquiry was allowed';
exception when unique_violation then
  raise notice 'PASS: a second locked inquiry was blocked';
end
$$;

-- ═══════════════════════════════════════════════════════════════
-- 7. A buyer cannot change their own inquiry status (no self-locking)
-- ═══════════════════════════════════════════════════════════════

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
-- 8. A buyer cannot delete the seller's listing
-- ═══════════════════════════════════════════════════════════════

do $$
begin
  delete from public.listings
  where id = 'bbbbbbbb-0000-4000-8000-000000000001';
  raise exception 'FAIL: buyer deleted a listing they do not own';
exception when insufficient_privilege then
  raise notice 'PASS: buyer could not delete another seller''s listing';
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
exception when check_violation or insufficient_privilege then
  raise notice 'PASS: buyer could not escalate their own role';
end
$$;

rollback;
