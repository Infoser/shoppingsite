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
grant select on public.profiles to anon, authenticated;
grant select on public.inquiries to authenticated;
grant select on public.messages to authenticated;
grant select on public.reports to authenticated;

grant insert, update, delete on public.listings to authenticated;
grant insert, delete on public.listing_images to authenticated;
grant insert, update on public.inquiries to authenticated;
grant insert on public.messages to authenticated;
grant insert on public.reports to authenticated;
grant update, delete on public.reports to authenticated;

grant usage, select on sequence public.listings_id_seq to authenticated;
grant usage, select on sequence public.listing_images_id_seq to authenticated;
grant usage, select on sequence public.inquiries_id_seq to authenticated;
grant usage, select on sequence public.messages_id_seq to authenticated;
grant usage, select on sequence public.reports_id_seq to authenticated;

-- ═══════════════════════════════════════════════════════════════
-- Profiles
-- ═══════════════════════════════════════════════════════════════

create policy "profiles are publicly readable"
  on public.profiles for select
  to anon, authenticated
  using (true);

-- A user may update their own display name / avatar, but never their role.
create policy "users update their own profile"
  on public.profiles for update
  to authenticated
  using ((select auth.uid()) = id)
  with check (
    (select auth.uid()) = id
    and role = (select role from public.profiles where id = (select auth.uid()))
  );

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

create policy "sellers delete their own listings"
  on public.listings for delete
  to authenticated
  using ((select auth.uid()) = seller_id);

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
