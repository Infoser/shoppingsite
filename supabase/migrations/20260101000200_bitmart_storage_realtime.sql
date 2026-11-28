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
-- Storage object validation
--
-- The bucket's `allowed_mime_types` is checked by the Storage API against the
-- content type the client *declared*, which it controls — so the bucket
-- setting alone cannot tell a real photo from a renamed HTML file.
--
-- This trigger therefore enforces the two things that can actually be
-- checked server-side:
--
--   1. the object path has the exact shape {user_id}/{listing_id}/{file},
--      so a user cannot scatter objects into arbitrary folders of the
--      public bucket; and
--   2. the first folder is the uploader's own uid, so a user cannot write
--      into someone else's namespace.
--
-- Content sniffing is NOT attempted here: `storage.objects.metadata` only
-- ever carries the declared MIME type, so re-reading it would add no
-- protection. Real content validation belongs in an Edge Function that
-- decodes the image, or behind a dedicated upload proxy.
-- ═══════════════════════════════════════════════════════════════

create or replace function public.storage_validate_listing_image()
returns trigger
language plpgsql
security definer
set search_path = public, storage
as $$
declare
  folders text[];
  uploader uuid;
begin
  if new.bucket_id <> 'listing-images' then
    return new;
  end if;

  -- `storage.foldername` returns the folders only (not the file name), so a
  -- well-formed path yields exactly two entries. `array_length` returns NULL
  -- for an empty array, so compare with `coalesce` — a NULL comparison is
  -- not true and would silently let malformed paths through.
  folders := storage.foldername(new.name);
  if coalesce(array_length(folders, 1), 0) <> 2 then
    raise exception 'Invalid object path: %', new.name
      using errcode = '22023';
  end if;

  uploader := (select auth.uid());

  -- The service role has no `sub` claim, so `auth.uid()` is NULL. Service
  -- role writes (seed scripts, admin tooling) are trusted; user writes must
  -- match their own uid.
  if uploader is not null and folders[1] <> uploader::text then
    raise exception 'Object path must start with your user id'
      using errcode = '42501';
  end if;

  return new;
end;
$$;

drop trigger if exists storage_validate_listing_image on storage.objects;
create trigger storage_validate_listing_image
  before insert or update of name on storage.objects
  for each row execute function public.storage_validate_listing_image();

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
