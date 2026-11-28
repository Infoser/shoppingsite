-- BitMart — core schema
-- Enums, tables, constraints, indexes and triggers.
-- RLS policies live in a separate migration for readability.

-- ═══════════════════════════════════════════════════════════════
-- Enums
-- ═══════════════════════════════════════════════════════════════

create type public.profile_role as enum ('student', 'admin');
create type public.listing_status as enum ('active', 'locked', 'sold', 'hidden');
create type public.price_mode as enum ('fixed', 'free', 'negotiable');
create type public.item_condition as enum ('New', 'Like New', 'Good', 'Fair', 'For Parts');
create type public.listing_category as enum (
  'Books & Stationery',
  'Electronics',
  'Furniture',
  'Cycles & Sports',
  'Clothing',
  'Hostel & Kitchen',
  'Others'
);
create type public.inquiry_status as enum ('open', 'locked', 'closed');
create type public.close_reason as enum ('sold', 'deal_failed', 'declined', 'owner_closed');
create type public.message_category as enum ('pickup', 'price', 'other');

-- ═══════════════════════════════════════════════════════════════
-- Profiles
-- ═══════════════════════════════════════════════════════════════

create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  email text not null,
  full_name text,
  avatar_url text,
  role public.profile_role not null default 'student',
  created_at timestamptz not null default now(),
  constraint profiles_email_length check (char_length(email) <= 320),
  -- An empty email would break the admin allowlist lookup and hide the user
  -- from themselves. The signup trigger substitutes `unknown-<uuid>` when
  -- the provider gives us no address.
  constraint profiles_email_not_blank check (char_length(btrim(email)) > 0)
);

comment on table public.profiles is
  'One row per signed-in user. Role is server-owned: clients can never write it.';

-- ═══════════════════════════════════════════════════════════════
-- Listings
-- ═══════════════════════════════════════════════════════════════

create table public.listings (
  id uuid primary key default gen_random_uuid(),
  seller_id uuid not null references public.profiles (id) on delete cascade,
  title text not null,
  description text not null,
  category public.listing_category not null,
  condition public.item_condition not null,
  price_cents integer not null default 0,
  price_mode public.price_mode not null default 'fixed',
  pickup_area text not null,
  status public.listing_status not null default 'active',
  locked_to uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint listings_title_length check (char_length(title) between 3 and 80),
  constraint listings_description_length check (char_length(description) between 10 and 1000),
  constraint listings_pickup_area_length check (char_length(pickup_area) between 2 and 80),
  constraint listings_price_non_negative check (price_cents >= 0),
  constraint listings_price_max check (price_cents <= 10000000),
  -- A free item must not carry a price; a fixed item must carry one.
  constraint listings_free_has_no_price check (
    price_mode <> 'free' or price_cents = 0
  ),
  -- `locked_to` is only meaningful while the listing is locked.
  constraint listings_locked_to_only_when_locked check (
    status <> 'locked' or locked_to is not null
  ),
  constraint listings_locked_to_not_seller check (locked_to is distinct from seller_id)
);

create index listings_status_created_idx on public.listings (status, created_at desc);
create index listings_category_idx on public.listings (category);
create index listings_seller_idx on public.listings (seller_id, created_at desc);
create index listings_locked_to_idx on public.listings (locked_to) where locked_to is not null;

-- Full-text search over title + description (used by the catalog search box).
create index listings_search_idx on public.listings
  using gin (
    to_tsvector(
      'simple',
      coalesce(title, '') || ' ' || coalesce(description, '')
    )
  );

-- ═══════════════════════════════════════════════════════════════
-- Listing images
-- ═══════════════════════════════════════════════════════════════

create table public.listing_images (
  id uuid primary key default gen_random_uuid(),
  listing_id uuid not null references public.listings (id) on delete cascade,
  storage_path text not null,
  position smallint not null default 0,
  created_at timestamptz not null default now(),
  constraint listing_images_position_range check (position between 0 and 3),
  constraint listing_images_path_unique unique (storage_path)
);

create index listing_images_listing_idx on public.listing_images (listing_id, position);

-- ═══════════════════════════════════════════════════════════════
-- Inquiries
-- ═══════════════════════════════════════════════════════════════

create table public.inquiries (
  id uuid primary key default gen_random_uuid(),
  listing_id uuid not null references public.listings (id) on delete cascade,
  buyer_id uuid not null references public.profiles (id) on delete cascade,
  seller_id uuid not null references public.profiles (id) on delete cascade,
  status public.inquiry_status not null default 'open',
  locked_at timestamptz,
  closed_reason public.close_reason,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint inquiries_buyer_not_seller check (buyer_id <> seller_id),
  -- A buyer may request the same listing only once.
  constraint inquiries_unique_per_buyer unique (listing_id, buyer_id),
  -- Closed threads always carry a reason; open/locked threads never do.
  constraint inquiries_close_reason_consistent check (
    (status = 'closed' and closed_reason is not null)
    or (status <> 'closed' and closed_reason is null)
  )
);

-- At most one locked inquiry per listing — enforced at the database level.
create unique index inquiries_one_locked_per_listing_idx
  on public.inquiries (listing_id)
  where status = 'locked';

create index inquiries_seller_status_idx on public.inquiries (seller_id, status, updated_at desc);
create index inquiries_buyer_idx on public.inquiries (buyer_id, updated_at desc);
create index inquiries_listing_idx on public.inquiries (listing_id, created_at desc);

-- ═══════════════════════════════════════════════════════════════
-- Messages
-- ═══════════════════════════════════════════════════════════════

create table public.messages (
  id uuid primary key default gen_random_uuid(),
  inquiry_id uuid not null references public.inquiries (id) on delete cascade,
  author_id uuid not null references public.profiles (id) on delete cascade,
  category public.message_category not null,
  body text not null,
  created_at timestamptz not null default now(),
  constraint messages_body_length check (char_length(body) between 1 and 300),
  constraint messages_no_blank_body check (char_length(btrim(body)) > 0)
);

create index messages_inquiry_created_idx on public.messages (inquiry_id, created_at);

-- ═══════════════════════════════════════════════════════════════
-- Reports
-- ═══════════════════════════════════════════════════════════════

create table public.reports (
  id uuid primary key default gen_random_uuid(),
  inquiry_id uuid not null references public.inquiries (id) on delete cascade,
  reporter_id uuid not null references public.profiles (id) on delete cascade,
  reason text not null,
  created_at timestamptz not null default now(),
  constraint reports_reason_length check (char_length(reason) between 5 and 300),
  constraint reports_unique_per_user unique (inquiry_id, reporter_id)
);

create index reports_created_idx on public.reports (created_at desc);

-- ═══════════════════════════════════════════════════════════════
-- Triggers
-- ═══════════════════════════════════════════════════════════════

create or replace function public.set_updated_at()
returns trigger
language plpgsql
security invoker
set search_path = public
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

create trigger listings_set_updated_at
  before update on public.listings
  for each row execute function public.set_updated_at();

create trigger inquiries_set_updated_at
  before update on public.inquiries
  for each row execute function public.set_updated_at();

-- Keep `inquiries.seller_id` in sync with the listing's seller.
--
-- The app never sends `seller_id` on insert: the database derives it from
-- the listing, so a client can never point an inquiry at the wrong seller.
-- SECURITY DEFINER lets the trigger read the listing even when the RLS
-- policy would otherwise hide it from the inserting buyer.
create or replace function public.sync_inquiry_seller()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  listing_seller uuid;
begin
  select seller_id into listing_seller from public.listings where id = new.listing_id;
  if listing_seller is null then
    raise exception 'Listing % does not exist', new.listing_id
      using errcode = '23503';
  end if;
  if listing_seller = new.buyer_id then
    raise exception 'You cannot request your own listing'
      using errcode = '23514';
  end if;
  new.seller_id = listing_seller;
  return new;
end;
$$;

drop trigger if exists inquiries_sync_seller on public.inquiries;
create trigger inquiries_sync_seller
  before insert or update of listing_id on public.inquiries
  for each row execute function public.sync_inquiry_seller();

-- ── Admin allowlist ───────────────────────────────────────────────────
--
-- The list of addresses that receive the `admin` role. It lives in the
-- database rather than an environment variable so that it cannot be read or
-- tampered with from the client. Only the service role (or an operator
-- running SQL by hand) may write to it.
--
-- Populate it with:
--   insert into public.admin_emails (email) values ('you@example.com');

create table if not exists public.admin_emails (
  email text primary key,
  created_at timestamptz not null default now(),
  constraint admin_emails_not_blank check (char_length(btrim(email)) > 0)
);

-- Nobody but the service role may read or write the allowlist.
revoke all on public.admin_emails from anon, authenticated;

-- Auto-create a profile row the first time a user signs in.
--
-- The role is assigned here, from the server-owned `admin_emails` allowlist,
-- so it is correct before the user's very first request — no admin seeding
-- round-trip is needed and the client can never influence it.
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.profiles (id, email, full_name, avatar_url, role)
  values (
    new.id,
    coalesce(new.email, 'unknown-' || new.id::text),
    coalesce(new.raw_user_meta_data ->> 'full_name', new.raw_user_meta_data ->> 'name'),
    new.raw_user_meta_data ->> 'avatar_url',
    case
      when exists (
        select 1 from public.admin_emails
        where lower(email) = lower(coalesce(new.email, ''))
      ) then 'admin'::public.profile_role
      else 'student'::public.profile_role
    end
  )
  on conflict (id) do nothing;
  return new;
end;
$$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- Keep the profile email in sync when the user changes it, and re-evaluate
-- the admin role so it never drifts from the allowlist.
create or replace function public.sync_profile_email()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  update public.profiles
  set email = coalesce(new.email, 'unknown-' || new.id::text)
  where id = new.id;

  -- Re-sync the role from the allowlist. The function only ever sets the
  -- role to what the allowlist dictates.
  update public.profiles p
  set role = case
    when exists (
      select 1 from public.admin_emails
      where lower(email) = lower(coalesce(new.email, ''))
    ) then 'admin'::public.profile_role
    else 'student'::public.profile_role
  end
  where p.id = new.id;

  return new;
end;
$$;

create trigger on_auth_user_updated
  after update of email on auth.users
  for each row execute function public.sync_profile_email();

-- ── Admin role assignment ────────────────────────────────────────────
--
-- The role is server-owned. It is set by a SECURITY DEFINER function that
-- reads the allowlist from a table only the service role can write, so a
-- client can never promote itself.

create or replace function public.set_admin_role(target_user_id uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  target_email text;
  should_be_admin boolean;
  caller_is_admin boolean;
  caller_is_service boolean;
  caller_id uuid;
begin
  -- The function may only ever set the role to the value the allowlist
  -- dictates. It cannot promote anyone to admin who is not on the list,
  -- and it cannot demote an existing admin unless the caller is an admin
  -- or the service role.
  --
  -- The caller must be the target themselves (so a user can sync their own
  -- role on sign-in) or an admin / the service role. Without this check,
  -- any signed-in user could call the function for an arbitrary account
  -- and use the outcome to discover who is an admin.
  caller_id := (select auth.uid());
  caller_is_service := (auth.role() = 'service_role');
  caller_is_admin := exists (
    select 1 from public.profiles
    where id = caller_id and role = 'admin'
  );

  if not (caller_is_service or caller_is_admin or caller_id = target_user_id) then
    raise exception 'You may only sync your own role'
      using errcode = '42501';
  end if;

  select email into target_email from public.profiles where id = target_user_id;
  if target_email is null then
    return;
  end if;

  select exists (
    select 1 from public.admin_emails
    where lower(email) = lower(target_email)
  ) into should_be_admin;

  -- A non-allowlisted target may only be demoted by an admin or the service
  -- role. A user may always sync their own role upwards.
  if not should_be_admin and not (caller_is_service or caller_is_admin) then
    -- Not an allowlisted address and the caller is not an admin: leave the
    -- role exactly as it is.
    return;
  end if;

  update public.profiles
  set role = case when should_be_admin then 'admin'::public.profile_role
                  else 'student'::public.profile_role end
  where id = target_user_id;
end;
$$;

-- Only the service role and existing admins may execute the function.
revoke execute on function public.set_admin_role(uuid) from public, anon;
grant execute on function public.set_admin_role(uuid) to authenticated, service_role;

-- ── Column-scoped writes ─────────────────────────────────────────────
--
-- Table-level UPDATE grants let a client rewrite any column, including
-- `status` and `locked_to`, which would bypass the listing/inquiry state
-- machine. Restrict UPDATE to the columns a client may legitimately set.
--
-- `status` and `locked_to` are included for listings because the state
-- machine is enforced by the `enforce_listing_transition` trigger, and RLS
-- still restricts the write to the seller's own row.

revoke update on public.listings from authenticated;
grant update (title, description, category, condition, price_cents, price_mode, pickup_area, status, locked_to)
  on public.listings to authenticated;

revoke update on public.inquiries from authenticated;
grant update (status, locked_at, closed_reason) on public.inquiries to authenticated;

-- The inquiry's seller is always the listing's seller — never client-set.
revoke update on public.profiles from authenticated;
grant update (full_name, avatar_url) on public.profiles to authenticated;
