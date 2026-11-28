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
  constraint profiles_email_length check (char_length(email) <= 320)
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
  constraint inquiries_seller_matches_listing check (seller_id is not null),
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
create or replace function public.sync_inquiry_seller()
returns trigger
language plpgsql
security invoker
set search_path = public
as $$
declare
  listing_seller uuid;
begin
  select seller_id into listing_seller from public.listings where id = new.listing_id;
  if listing_seller is null then
    raise exception 'Listing % does not exist', new.listing_id;
  end if;
  if listing_seller = new.buyer_id then
    raise exception 'You cannot request your own listing';
  end if;
  new.seller_id = listing_seller;
  return new;
end;
$$;

create trigger inquiries_sync_seller
  before insert on public.inquiries
  for each row execute function public.sync_inquiry_seller();

-- Auto-create a profile row the first time a user signs in.
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.profiles (id, email, full_name, avatar_url)
  values (
    new.id,
    coalesce(new.email, ''),
    coalesce(new.raw_user_meta_data ->> 'full_name', new.raw_user_meta_data ->> 'name'),
    new.raw_user_meta_data ->> 'avatar_url'
  )
  on conflict (id) do nothing;
  return new;
end;
$$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();
