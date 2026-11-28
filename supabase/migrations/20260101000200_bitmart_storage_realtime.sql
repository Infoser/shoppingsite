-- BitMart — Storage + Realtime
--
-- Listing photos live in a public-read bucket. Object paths are prefixed with
-- the uploader's uid so write/delete policies can be scoped to the owner:
--   {user_id}/{listing_id}/{uuid}.{ext}

-- ═══════════════════════════════════════════════════════════════
-- Bucket
-- ═══════════════════════════════════════════════════════════════

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'listing-images',
  'listing-images',
  true,
  5242880, -- 5 MB
  array['image/jpeg', 'image/png', 'image/webp', 'image/avif']
)
on conflict (id) do nothing;

-- ═══════════════════════════════════════════════════════════════
-- Storage policies
-- ═══════════════════════════════════════════════════════════════

create policy "listing photos are publicly readable"
  on storage.objects for select
  to anon, authenticated
  using (bucket_id = 'listing-images');

-- Only signed-in users may upload, and only into their own uid folder.
create policy "users upload to their own folder"
  on storage.objects for insert
  to authenticated
  with check (
    bucket_id = 'listing-images'
    and (storage.foldername(name))[1] = (select auth.uid())::text
  );

-- Update requires SELECT + INSERT + UPDATE (Supabase storage upsert semantics).
create policy "users update their own uploads"
  on storage.objects for update
  to authenticated
  using (
    bucket_id = 'listing-images'
    and (storage.foldername(name))[1] = (select auth.uid())::text
  )
  with check (
    bucket_id = 'listing-images'
    and (storage.foldername(name))[1] = (select auth.uid())::text
  );

create policy "users delete their own uploads"
  on storage.objects for delete
  to authenticated
  using (
    bucket_id = 'listing-images'
    and (storage.foldername(name))[1] = (select auth.uid())::text
  );

-- ═══════════════════════════════════════════════════════════════
-- Realtime
--
-- Live chat needs the `messages` table in the `supabase_realtime` publication.
-- The publication is created by Supabase by default; add the table if missing.
-- ═══════════════════════════════════════════════════════════════

do $$
begin
  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime'
      and schemaname = 'public'
      and tablename = 'messages'
  ) then
    alter publication supabase_realtime add table public.messages;
  end if;
end
$$;
