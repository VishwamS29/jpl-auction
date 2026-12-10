-- =====================================================================
-- JPL Auction — Supabase-only setup. Run AFTER schema.sql.
-- Safe to run again.
-- =====================================================================

-- Live updates: the website listens to changes on these tables.
do $$
declare
  t text;
begin
  foreach t in array array['settings', 'teams', 'players', 'auction_state', 'bids', 'auction_log'] loop
    if not exists (select 1 from pg_publication_tables
                   where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = t) then
      execute format('alter publication supabase_realtime add table public.%I', t);
    end if;
  end loop;
end $$;

-- Photo storage for player photos and team logos (public read, max 2 MB).
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('photos', 'photos', true, 2097152, array['image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do nothing;

-- Anyone may upload a new photo (the registration forms need this).
-- Nobody but the project owner can overwrite or delete photos.
drop policy if exists "public photo upload" on storage.objects;
create policy "public photo upload" on storage.objects
  for insert to anon, authenticated
  with check (bucket_id = 'photos');
