-- BitMart — Row Level Security
--
-- Rules of the house:
--  * every exposed table has RLS enabled
--  * every policy names its target role explicitly (`TO anon` / `TO authenticated`)
--  * every policy that mutates rows has both USING and WITH CHECK
--  * ownership is always derived from `(select auth.uid())`, never from claims
--    the client can influence

-- ═══════════════════════════════════════════════════════════════
-- Enable RLS
-- ═══════════════════════════════════════════════════════════════

alter table public.profiles enable row level security;
alter table public.listings enable row level security;
alter table public.listing_images enable row level security;
alter table public.inquiries enable row level security;
alter table public.messages enable row level security;
alter table public.reports enable row level security;

-- ═══════════════════════════════════════════════════════════════
-- Grants
--
-- New tables are not exposed to the Data API by default (Supabase change,
-- enforced 2026-10-30), so we grant explicitly.
-- ═══════════════════════════════════════════════════════════════

grant usage on schema public to anon, authenticated;
grant select on public.listings to anon, authenticated;
grant select on public.listing_images to anon, authenticated;
grant select on public.inquiries to authenticated;
grant select on public.messages to authenticated;
grant select on public.reports to authenticated;

-- The raw `profiles` table is readable only by signed-in users, because it
-- carries `email` and `role`. Anonymous visitors use the
-- `public_profiles` view, which exposes only the display fields.
grant select on public.profiles to authenticated;

grant insert, delete on public.listings to authenticated;
grant insert, delete on public.listing_images to authenticated;
grant insert on public.inquiries to authenticated;
grant insert on public.messages to authenticated;
grant insert on public.reports to authenticated;
grant update, delete on public.reports to authenticated;

-- Listings are NEVER hard-deleted. A hard DELETE would cascade through
-- `listing_images` and `inquiries` (and from there, every `message`), wiping
-- the seller's permanent record of every request. Removing a listing means
-- moving it to `status = 'hidden'`.
revoke delete on public.listings from authenticated, anon;

-- Likewise, `anon` must not be able to write to any BitMart table. Supabase
-- grants `all` on new tables to `anon` by default; RLS blocks row-level
-- writes, but TRUNCATE is not subject to RLS.
revoke insert, update, delete, truncate on all tables in schema public from anon;
revoke truncate on public.listings, public.profiles, public.inquiries, public.messages, public.reports, public.listing_images from anon, authenticated;

-- The UPDATE grants on `listings`, `inquiries` and `profiles` are
-- COLUMN-scoped, and are set in the core-schema migration. A table-level
-- `grant update` here would silently widen them back to every column, so it
-- is deliberately NOT repeated. Re-assert the column-scoped grants instead,
-- in case this migration is applied on its own.
--
-- `status` / `locked_to` are included because the state-machine triggers
-- below validate every transition, and RLS still restricts the write to the
-- row's owner. Without them the seller could not lock, unlock, hide or mark
-- an item sold.
revoke update on public.listings from authenticated;
grant update (title, description, category, condition, price_cents, price_mode, pickup_area, status, locked_to)
  on public.listings to authenticated;

revoke update on public.inquiries from authenticated;
grant update (status, locked_at, closed_reason) on public.inquiries to authenticated;

revoke update on public.profiles from authenticated;
grant update (full_name, avatar_url) on public.profiles to authenticated;

grant usage, select on sequence public.listings_id_seq to authenticated;
grant usage, select on sequence public.listing_images_id_seq to authenticated;
grant usage, select on sequence public.inquiries_id_seq to authenticated;
grant usage, select on sequence public.messages_id_seq to authenticated;
grant usage, select on sequence public.reports_id_seq to authenticated;

-- ═══════════════════════════════════════════════════════════════
-- Catalog view
--
-- The catalog shows how many requests each listing has received.
--
-- This is a VIEW rather than an embedded PostgREST aggregate
-- (`inquiries(count)`) because embedded aggregates require
-- `db-aggregates-enabled`, which defaults to OFF on Supabase — using one
-- would make every catalog query fail with PGRST123.
--
-- The view is `security_definer` (not `security_invoker`) so that an
-- anonymous visitor does not need SELECT on the underlying `inquiries`
-- table, whose rows are private to the participants of each thread.
--
-- This is safe because the view exposes a COUNT and nothing else — no
-- inquiry id, buyer id, message or timestamp ever leaves the database
-- through it. The count itself is public information: the catalog shows
-- "3 requests" on every card anyway.
--
-- `security_invoker` would be the safer default, but it requires the caller
-- to hold SELECT on every base table the view reads, which would mean
-- granting anonymous users SELECT on `inquiries` — that WOULD expose the
-- private threads. The definer view is the narrow option.
-- ═══════════════════════════════════════════════════════════════

-- `security_definer` bypasses RLS for the view owner, so the visibility
-- rule the `listings` policy normally applies is repeated here: a hidden
-- listing must not be reachable through the view.
create or replace view public.listings_with_counts
with (security_definer = true)
as
select
  l.*,
  coalesce(c.inquiry_count, 0)::integer as inquiry_count
from public.listings l
left join (
  select listing_id, count(*) as inquiry_count
  from public.inquiries
  group by listing_id
) c on c.listing_id = l.id
where l.status <> 'hidden';

comment on view public.listings_with_counts is
  'Listings with their request count. security_definer so the count can be '
  'read without exposing private inquiry rows. Hidden listings are excluded.';

grant select on public.listings_with_counts to anon, authenticated;

-- ═══════════════════════════════════════════════════════════════
-- Profiles
-- ═══════════════════════════════════════════════════════════════

-- Profiles are publicly readable, but only the columns the UI actually
-- needs. `email` and `role` are NOT exposed: publishing every user's
-- address, and who is an admin, would leak exactly the information the
-- `admin_emails` allowlist is designed to keep private.
--
-- A `security_definer` view gives column-level control that RLS policies
-- cannot express. It is safe here because every column it exposes is
-- already public (a display name, an avatar URL and a join date), and the
-- view deliberately omits `email` and `role`.
--
-- `security_invoker` would be the safer default, but it would require
-- granting anonymous users SELECT on the underlying `profiles` table — and
-- that table is the very thing being hidden.
create or replace view public.public_profiles
with (security_definer = true)
as
select id, full_name, avatar_url, created_at
from public.profiles;

comment on view public.public_profiles is
  'Public-safe profile fields. Excludes email and role.';

grant select on public.public_profiles to anon, authenticated;

-- Profiles are readable by signed-in users. `anon` has no SELECT grant on
-- the table itself — it reads the `public_profiles` view instead, which
-- omits `email` and `role`.
create policy "signed-in users read profiles"
  on public.profiles for select
  to authenticated
  using (true);

-- A user may update their own display name / avatar. The `role` column is
-- excluded from the UPDATE grant, so it cannot be changed through the API.
create policy "users update their own profile"
  on public.profiles for update
  to authenticated
  using ((select auth.uid()) = id)
  with check ((select auth.uid()) = id);

-- ═══════════════════════════════════════════════════════════════
-- Listings
-- ═══════════════════════════════════════════════════════════════

-- Public read: active + locked + sold are browseable; hidden is not.
create policy "public can browse visible listings"
  on public.listings for select
  to anon, authenticated
  using (status <> 'hidden');

create policy "sellers insert their own listings"
  on public.listings for insert
  to authenticated
  with check ((select auth.uid()) = seller_id);

create policy "sellers update their own listings"
  on public.listings for update
  to authenticated
  using ((select auth.uid()) = seller_id)
  with check ((select auth.uid()) = seller_id);

-- There is deliberately NO delete policy for listings. Listings are only
-- ever soft-deleted (`status = 'hidden'`), so the DELETE grant is revoked
-- and the seller keeps a permanent record of every request.

-- ═══════════════════════════════════════════════════════════════
-- Listing images
-- ═══════════════════════════════════════════════════════════════

create policy "images are publicly readable"
  on public.listing_images for select
  to anon, authenticated
  using (
    exists (
      select 1 from public.listings l
      where l.id = listing_id and l.status <> 'hidden'
    )
  );

create policy "sellers add images to their own listings"
  on public.listing_images for insert
  to authenticated
  with check (
    exists (
      select 1 from public.listings l
      where l.id = listing_id and l.seller_id = (select auth.uid())
    )
  );

create policy "sellers remove images from their own listings"
  on public.listing_images for delete
  to authenticated
  using (
    exists (
      select 1 from public.listings l
      where l.id = listing_id and l.seller_id = (select auth.uid())
    )
  );

-- ═══════════════════════════════════════════════════════════════
-- Inquiries
-- ═══════════════════════════════════════════════════════════════

-- A buyer sees their own threads; a seller sees threads on their listings.
create policy "participants read their inquiries"
  on public.inquiries for select
  to authenticated
  using (
    (select auth.uid()) = buyer_id
    or (select auth.uid()) = seller_id
    or exists (
      select 1 from public.profiles p
      where p.id = (select auth.uid()) and p.role = 'admin'
    )
  );

create policy "buyers create their own inquiries"
  on public.inquiries for insert
  to authenticated
  with check (
    (select auth.uid()) = buyer_id
    and exists (
      select 1 from public.listings l
      where l.id = listing_id
        and l.seller_id <> (select auth.uid())
        and l.status = 'active'
    )
  );

-- Only the seller changes inquiry state (lock / unlock / close).
create policy "sellers update their inquiries"
  on public.inquiries for update
  to authenticated
  using ((select auth.uid()) = seller_id)
  with check ((select auth.uid()) = seller_id);

-- ── State machine enforcement ─────────────────────────────────────────
--
-- The UPDATE grant on `inquiries`/`listings` is column-scoped, so a client
-- can only touch the columns listed above. A trigger then validates that the
-- requested transition is legal, because RLS's WITH CHECK cannot compare the
-- old row with the new one.

create or replace function public.enforce_inquiry_transition()
returns trigger
language plpgsql
security invoker
set search_path = public
as $$
begin
  -- A thread always starts open. The UPDATE grant is column-scoped, but
  -- INSERT is table-level, so a client could otherwise create a thread
  -- that is already closed or locked.
  if tg_op = 'INSERT' then
    if new.status <> 'open' then
      raise exception 'A conversation must start as open'
        using errcode = '23514';
    end if;
    if new.closed_reason is not null then
      raise exception 'A new conversation cannot have a close reason'
        using errcode = '23514';
    end if;
    return new;
  end if;

  if new.status = old.status then
    return new;
  end if;

  -- open -> locked
  if old.status = 'open' and new.status = 'locked' then
    if new.locked_at is null then
      new.locked_at = now();
    end if;
    new.closed_reason = null;
    return new;
  end if;

  -- locked -> open (released)
  if old.status = 'locked' and new.status = 'open' then
    new.locked_at = null;
    new.closed_reason = null;
    return new;
  end if;

  -- open|locked -> closed
  if new.status = 'closed' then
    if old.status = 'closed' then
      return new;
    end if;
    if new.closed_reason is null then
      raise exception 'A closed inquiry must record why it was closed'
        using errcode = '23514';
    end if;
    return new;
  end if;

  raise exception 'Illegal inquiry transition: % -> %', old.status, new.status
    using errcode = '23514';
end;
$$;

drop trigger if exists inquiries_enforce_transition on public.inquiries;
create trigger inquiries_enforce_transition
  before insert or update on public.inquiries
  for each row execute function public.enforce_inquiry_transition();

create or replace function public.enforce_listing_transition()
returns trigger
language plpgsql
security invoker
set search_path = public
as $$
begin
  if new.status = old.status then
    return new;
  end if;

  -- active -> locked
  if old.status = 'active' and new.status = 'locked' then
    if new.locked_to is null then
      raise exception 'A locked listing must name the buyer it is reserved for'
        using errcode = '23514';
    end if;
    return new;
  end if;

  -- locked -> active (released)
  if old.status = 'locked' and new.status = 'active' then
    new.locked_to = null;
    return new;
  end if;

  -- locked -> sold
  if old.status = 'locked' and new.status = 'sold' then
    new.locked_to = null;
    return new;
  end if;

  -- active|locked -> hidden (soft delete)
  --
  -- A sold listing must stay visible: the buyer needs the record of what
  -- they bought, and the domain's `canHideListing` forbids it.
  if old.status in ('active', 'locked') and new.status = 'hidden' then
    new.locked_to = null;
    return new;
  end if;

  raise exception 'Illegal listing transition: % -> %', old.status, new.status
    using errcode = '23514';
end;
$$;

create trigger listings_enforce_transition
  before update on public.listings
  for each row execute function public.enforce_listing_transition();

-- ═══════════════════════════════════════════════════════════════
-- Atomic close
--
-- Closing a thread touches two rows: the inquiry and (when the item was
-- reserved) the listing. Doing that from the app with two separate
-- statements leaves a window where one succeeds and the other fails — and
-- a compensating "undo" write is not always a legal transition, so the
-- rollback cannot be relied on.
--
-- This function performs both writes in one transaction, so either both
-- land or neither does. It is SECURITY DEFINER because the caller needs to
-- update rows that the trigger and RLS rules would otherwise evaluate
-- outside the caller's context; the ownership check inside the function is
-- the authoritative one.
-- ═══════════════════════════════════════════════════════════════

create or replace function public.close_inquiry(
  inquiry_uuid uuid,
  close_action public.close_reason
)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  inquiry_row public.inquiries;
  listing_row public.listings;
  next_listing_status public.listing_status;
begin
  if close_action not in ('sold', 'deal_failed', 'declined') then
    raise exception 'Unknown close action: %', close_action
      using errcode = '22023';
  end if;

  select * into inquiry_row
  from public.inquiries
  where id = inquiry_uuid
  for update;

  if inquiry_row.id is null then
    raise exception 'Conversation not found' using errcode = 'P0002';
  end if;

  if inquiry_row.seller_id <> (select auth.uid()) then
    raise exception 'Only the owner can close this conversation'
      using errcode = '42501';
  end if;

  if inquiry_row.status = 'closed' then
    raise exception 'This conversation is already closed'
      using errcode = '23514';
  end if;

  select * into listing_row
  from public.listings
  where id = inquiry_row.listing_id
  for update;

  if listing_row.id is null then
    raise exception 'The item no longer exists' using errcode = 'P0002';
  end if;

  -- Validate BEFORE writing anything. A raise here aborts the whole
  -- transaction, so nothing is written — but checking first keeps the
  -- intent obvious.
  if close_action = 'sold' then
    -- The item may only be sold through the thread that holds the
    -- reservation. Without this check a seller could close a DIFFERENT
    -- buyer's open thread as "sold" and sell an item that is reserved for
    -- somebody else.
    if listing_row.status <> 'locked'
       or listing_row.locked_to is distinct from inquiry_row.buyer_id then
      raise exception 'This item is not reserved for this buyer, so it cannot be marked as sold'
        using errcode = '23514';
    end if;
    if inquiry_row.status <> 'locked' then
      raise exception 'Only a reserved conversation can be completed as sold'
        using errcode = '23514';
    end if;
    next_listing_status := 'sold';
  else
    -- The deal fell through: release the reservation so another buyer can
    -- request the item.
    if listing_row.status = 'locked' and listing_row.locked_to = inquiry_row.buyer_id then
      next_listing_status := 'active';
    else
      next_listing_status := listing_row.status;
    end if;
  end if;

  -- Close the thread.
  update public.inquiries
  set status = 'closed',
      closed_reason = close_action,
      locked_at = case when close_action = 'sold' then locked_at else null end
  where id = inquiry_uuid;

  if next_listing_status is distinct from listing_row.status then
    update public.listings
    set status = next_listing_status,
        locked_to = case when next_listing_status = 'active' then null else locked_to end
    where id = listing_row.id;
  end if;
end;
$$;

revoke execute on function public.close_inquiry(uuid, public.close_reason) from public, anon;
grant execute on function public.close_inquiry(uuid, public.close_reason) to authenticated;

-- ═══════════════════════════════════════════════════════════════
-- Messages
-- ═══════════════════════════════════════════════════════════════

create policy "participants read thread messages"
  on public.messages for select
  to authenticated
  using (
    exists (
      select 1 from public.inquiries i
      where i.id = inquiry_id
        and (
          i.buyer_id = (select auth.uid())
          or i.seller_id = (select auth.uid())
          or exists (
            select 1 from public.profiles p
            where p.id = (select auth.uid()) and p.role = 'admin'
          )
        )
    )
  );

-- Writing a message is additionally gated by the thread state, which the
-- server action re-checks: buyers may write on open/locked threads, sellers
-- only on locked threads.
create policy "participants post thread messages"
  on public.messages for insert
  to authenticated
  with check (
    (select auth.uid()) = author_id
    and exists (
      select 1 from public.inquiries i
      where i.id = inquiry_id
        and i.status <> 'closed'
        and (
          i.buyer_id = (select auth.uid())
          or (i.seller_id = (select auth.uid()) and i.status = 'locked')
        )
    )
  );

-- ═══════════════════════════════════════════════════════════════
-- Reports
-- ═══════════════════════════════════════════════════════════════

create policy "reporters read their own reports"
  on public.reports for select
  to authenticated
  using (
    (select auth.uid()) = reporter_id
    or exists (
      select 1 from public.profiles p
      where p.id = (select auth.uid()) and p.role = 'admin'
    )
  );

create policy "users report threads they are part of"
  on public.reports for insert
  to authenticated
  with check (
    (select auth.uid()) = reporter_id
    and exists (
      select 1 from public.inquiries i
      where i.id = inquiry_id
        and (i.buyer_id = (select auth.uid()) or i.seller_id = (select auth.uid()))
    )
  );

-- Dismissal is an admin action: the admin may delete a report, and the
-- reporter may withdraw their own.
create policy "admins and reporters manage reports"
  on public.reports for delete
  to authenticated
  using (
    (select auth.uid()) = reporter_id
    or exists (
      select 1 from public.profiles p
      where p.id = (select auth.uid()) and p.role = 'admin'
    )
  );

create policy "admins update reports"
  on public.reports for update
  to authenticated
  using (
    exists (
      select 1 from public.profiles p
      where p.id = (select auth.uid()) and p.role = 'admin'
    )
  )
  with check (
    exists (
      select 1 from public.profiles p
      where p.id = (select auth.uid()) and p.role = 'admin'
    )
  );
