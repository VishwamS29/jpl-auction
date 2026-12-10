-- =====================================================================
-- Upgrade 001 (2026-12-10): one base price instead of categories,
-- no wicket-keeper role, minimum squad 10.
--
-- Run this ONCE on a database created with the first version of
-- schema.sql, then run schema.sql again. Settings, teams, players and the
-- admin PIN are kept.
-- =====================================================================

-- One base price for every player. Start from the cheapest category price.
alter table public.settings add column if not exists base_price int not null default 1000 check (base_price > 0);
do $$
begin
  if to_regclass('public.categories') is not null then
    update public.settings
       set base_price = coalesce((select min(base_price) from public.categories), base_price)
     where id = 1;
  end if;
end $$;

-- Minimum squad of 10 (raise the maximum too if it was lower).
update public.settings set max_squad = greatest(max_squad, 10) where id = 1;
update public.settings set min_squad = 10 where id = 1;
alter table public.settings alter column min_squad set default 10;

-- Drop categories.
drop function if exists public.admin_save_category(text, text, text, text, int, int);
drop function if exists public.admin_delete_category(text, text);
drop function if exists private.next_bid(int, int);
alter table public.players drop column if exists category_code;
drop table if exists public.categories;

-- Roles: batter, bowler, all-rounder. Existing wicket-keepers become batters.
update public.players set role = 'batter' where role = 'wicket_keeper';
alter table public.players drop constraint if exists players_role_check;
alter table public.players add constraint players_role_check
  check (role in ('batter', 'bowler', 'all_rounder'));
