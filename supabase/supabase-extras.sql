-- =====================================================================
-- JPL Auction — Supabase-only setup. Run AFTER schema.sql.
-- =====================================================================

-- Live updates: the website listens to changes on these tables.
alter publication supabase_realtime add table
  public.settings, public.categories, public.teams, public.players,
  public.auction_state, public.bids, public.auction_log;

-- Photo storage for player photos and team logos (public read, max 2 MB).
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('photos', 'photos', true, 2097152, array['image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do nothing;

-- Anyone may upload a new photo (the registration forms need this).
-- Nobody but the project owner can overwrite or delete photos.
create policy "public photo upload" on storage.objects
  for insert to anon, authenticated
  with check (bucket_id = 'photos');
