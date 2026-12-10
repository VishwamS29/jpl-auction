-- =====================================================================
-- JPL Auction — database schema, rules and admin functions
--
-- New project: run this whole file in Supabase (SQL Editor → New query),
-- then run supabase/supabase-extras.sql (photo storage + live updates).
--
-- Upgrading an existing project: run the files in supabase/migrations/
-- that you have not run yet, then run this file again. It is safe to
-- re-run: it never deletes data, settings or the admin PIN.
--
-- Security model
--   * Anyone (the "anon"/publishable key used by the website) can READ
--     approved teams, approved players, settings and the live auction state.
--   * Nobody can write to tables directly. All writes go through the
--     functions below. Registration functions are public; every admin
--     function needs the admin PIN, which is stored only as a bcrypt hash.
--   * Phone numbers live in separate tables that the website cannot read.
--     Only the PIN-protected admin_list_registrations function returns them.
--
-- The default admin PIN is  change-me  — change it from the admin screen
-- (Settings → Change PIN) before sharing any link.
-- =====================================================================

create schema if not exists extensions;
create extension if not exists pgcrypto with schema extensions;
create schema if not exists private;   -- helpers, not exposed to the website

-- ---------------------------------------------------------------------
-- Tables
-- ---------------------------------------------------------------------

create table if not exists public.settings (
  id int primary key default 1 check (id = 1),
  league_name text not null default 'JPL',
  league_name_mr text not null default 'जेपीएल',
  currency_label text not null default 'pts',
  team_purse int not null default 100000 check (team_purse > 0),
  base_price int not null default 1000 check (base_price > 0),
  min_squad int not null default 10 check (min_squad >= 1),
  max_squad int not null default 12,
  -- Registration stays closed until the admin opens it (Settings).
  player_registration_open boolean not null default false,
  team_registration_open boolean not null default false,
  -- Bid steps: while the current bid is below "below", each bid adds "step".
  -- The last entry must have "below": null (applies to every higher bid).
  increments jsonb not null default
    '[{"below":5000,"step":500},{"below":20000,"step":1000},{"below":null,"step":2000}]',
  check (max_squad >= min_squad)
);
insert into public.settings (id) values (1) on conflict (id) do nothing;

create table if not exists public.teams (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  name_mr text not null default '',
  owner_name text not null,
  logo_url text,
  color text not null default '#1f6feb' check (color ~ '^#[0-9a-fA-F]{6}$'),
  status text not null default 'pending' check (status in ('pending', 'approved', 'rejected')),
  purse int check (purse is null or purse > 0),     -- null = use settings.team_purse
  created_at timestamptz not null default now()
);

create table if not exists public.team_contacts (
  team_id uuid primary key references public.teams (id) on delete cascade,
  phone text not null unique
);

create table if not exists public.players (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  name_mr text not null default '',
  role text not null constraint players_role_check check (role in ('batter', 'bowler', 'all_rounder')),
  batting_style text check (batting_style in ('right', 'left')),
  bowling_style text check (bowling_style in ('none', 'right_fast', 'right_spin', 'left_fast', 'left_spin')),
  area text,
  photo_url text,
  status text not null default 'pending' check (status in ('pending', 'approved', 'rejected')),
  auction_status text not null default 'available' check (auction_status in ('available', 'sold', 'unsold')),
  team_id uuid references public.teams (id),
  sold_price int,
  lot_no int,
  created_at timestamptz not null default now(),
  check ((auction_status = 'sold') = (team_id is not null and sold_price is not null))
);

create table if not exists public.player_contacts (
  player_id uuid primary key references public.players (id) on delete cascade,
  phone text not null unique
);

create table if not exists public.auction_state (
  id int primary key default 1 check (id = 1),
  phase text not null default 'idle' check (phase in ('idle', 'bidding', 'paused')),
  round int not null default 1,
  current_player_id uuid references public.players (id),
  current_bid int,
  leading_team_id uuid references public.teams (id),
  updated_at timestamptz not null default now()
);
insert into public.auction_state (id) values (1) on conflict (id) do nothing;

create table if not exists public.bids (
  id bigint generated always as identity primary key,
  player_id uuid not null references public.players (id) on delete cascade,
  team_id uuid not null references public.teams (id) on delete cascade,
  amount int not null,
  round int not null,
  created_at timestamptz not null default now()
);
create index if not exists bids_player_round_idx on public.bids (player_id, round, id);

create table if not exists public.auction_log (
  id bigint generated always as identity primary key,
  event text not null check (event in ('sold', 'unsold', 'sale_reverted')),
  player_id uuid references public.players (id) on delete cascade,
  team_id uuid references public.teams (id) on delete set null,
  amount int,
  created_at timestamptz not null default now()
);

create table if not exists public.admin_secret (
  id int primary key default 1 check (id = 1),
  pin_hash text not null
);
insert into public.admin_secret (id, pin_hash)
values (1, extensions.crypt('change-me', extensions.gen_salt('bf')))
on conflict (id) do nothing;

-- ---------------------------------------------------------------------
-- Row level security: read-only public access, no direct writes
-- ---------------------------------------------------------------------

alter table public.settings        enable row level security;
alter table public.teams           enable row level security;
alter table public.team_contacts   enable row level security;
alter table public.players         enable row level security;
alter table public.player_contacts enable row level security;
alter table public.auction_state   enable row level security;
alter table public.bids            enable row level security;
alter table public.auction_log     enable row level security;
alter table public.admin_secret    enable row level security;

drop policy if exists "public read" on public.settings;
drop policy if exists "public read" on public.auction_state;
drop policy if exists "public read" on public.bids;
drop policy if exists "public read" on public.auction_log;
drop policy if exists "approved only" on public.teams;
drop policy if exists "approved only" on public.players;
create policy "public read" on public.settings      for select using (true);
create policy "public read" on public.auction_state for select using (true);
create policy "public read" on public.bids          for select using (true);
create policy "public read" on public.auction_log   for select using (true);
create policy "approved only" on public.teams   for select using (status = 'approved');
create policy "approved only" on public.players for select using (status = 'approved');
-- team_contacts, player_contacts, admin_secret: no policies = no access.

revoke all on public.team_contacts, public.player_contacts, public.admin_secret from anon, authenticated;
revoke insert, update, delete, truncate on
  public.settings, public.teams, public.players,
  public.auction_state, public.bids, public.auction_log
  from anon, authenticated;
grant select on
  public.settings, public.teams, public.players,
  public.auction_state, public.bids, public.auction_log
  to anon, authenticated;

-- ---------------------------------------------------------------------
-- Private helpers
-- ---------------------------------------------------------------------

create or replace function private.check_pin(p_pin text) returns void
language plpgsql stable security definer set search_path = public, extensions as $$
begin
  if p_pin is null or not exists (
    select 1 from public.admin_secret where pin_hash = extensions.crypt(p_pin, pin_hash)
  ) then
    raise exception 'INVALID_PIN';
  end if;
end $$;

-- Next bid amount: the base price for the first bid, otherwise current + step.
create or replace function private.next_bid(p_current int) returns int
language plpgsql stable set search_path = public as $$
declare
  s public.settings;
  i int;
begin
  select * into s from public.settings where id = 1;
  if p_current is null then
    return s.base_price;
  end if;
  for i in 0 .. jsonb_array_length(s.increments) - 1 loop
    if (s.increments -> i ->> 'below') is null or p_current < (s.increments -> i ->> 'below')::int then
      return p_current + (s.increments -> i ->> 'step')::int;
    end if;
  end loop;
  return p_current + (s.increments -> -1 ->> 'step')::int;
end $$;

-- Purse, amount spent and squad size of a team.
create or replace function private.team_budget(p_team uuid, out purse int, out spent int, out squad int)
language sql stable set search_path = public as $$
  select coalesce(t.purse, s.team_purse),
         coalesce((select sum(p.sold_price) from public.players p
                   where p.team_id = t.id and p.auction_status = 'sold'), 0)::int,
         (select count(*) from public.players p
          where p.team_id = t.id and p.auction_status = 'sold')::int
  from public.teams t cross join public.settings s
  where t.id = p_team and s.id = 1
$$;

-- Why a team cannot bid p_amount, or null if it can.
--   SQUAD_FULL  squad already has max_squad players
--   OVER_PURSE  bid is more than the purse left
--   RESERVE     after this bid the team could not pay the base price for
--               every slot still needed to reach min_squad. In other words
--               the highest bid allowed is:
--                 purse left − base price × (min_squad − squad − 1)
create or replace function private.bid_block_reason(p_team uuid, p_amount int) returns text
language plpgsql stable set search_path = public as $$
declare
  b record;
  s public.settings;
  need int;
begin
  select * into s from public.settings where id = 1;
  select * into b from private.team_budget(p_team);
  if b.purse is null then
    return 'TEAM_NOT_FOUND';
  end if;
  if b.squad >= s.max_squad then
    return 'SQUAD_FULL';
  end if;
  if p_amount > b.purse - b.spent then
    return 'OVER_PURSE';
  end if;
  need := greatest(s.min_squad - (b.squad + 1), 0);
  if b.purse - b.spent - p_amount < need * s.base_price then
    return 'RESERVE';
  end if;
  return null;
end $$;

create or replace function private.clean_text(p text, max_len int) returns text
language sql immutable as $$
  select nullif(left(btrim(coalesce(p, '')), max_len), '')
$$;

create or replace function private.clean_phone(p text) returns text
language plpgsql immutable as $$
declare
  digits text := regexp_replace(coalesce(p, ''), '\D', '', 'g');
begin
  if length(digits) < 10 or length(digits) > 13 then
    raise exception 'INVALID_PHONE';
  end if;
  -- Keep the 10-digit mobile number so "+91 98765 43210" and "9876543210" match.
  return right(digits, 10);
end $$;

create or replace function private.clean_url(p text) returns text
language plpgsql immutable as $$
begin
  if p is null or p = '' then
    return null;
  end if;
  if p !~ '^https://' or length(p) > 500 then
    raise exception 'INVALID_URL';
  end if;
  return p;
end $$;

-- ---------------------------------------------------------------------
-- Public registration (no PIN)
-- name_mr is filled in by the website (automatic Marathi transliteration).
-- ---------------------------------------------------------------------

create or replace function public.register_player(p jsonb) returns uuid
language plpgsql security definer set search_path = public as $$
declare
  v_id uuid;
  v_phone text;
  v_name text := private.clean_text(p ->> 'name', 80);
begin
  if not (select player_registration_open from public.settings where id = 1) then
    raise exception 'REGISTRATION_CLOSED';
  end if;
  if v_name is null then
    raise exception 'NAME_REQUIRED';
  end if;
  if private.clean_url(p ->> 'photo_url') is null then
    raise exception 'PHOTO_REQUIRED';
  end if;
  if not coalesce((p ->> 'agreed')::boolean, false) then
    raise exception 'TERMS_REQUIRED';
  end if;
  v_phone := private.clean_phone(p ->> 'phone');
  if exists (select 1 from public.player_contacts where phone = v_phone) then
    raise exception 'DUPLICATE_PHONE';
  end if;
  insert into public.players (name, name_mr, role, batting_style, bowling_style, area, photo_url)
  values (
    v_name,
    coalesce(private.clean_text(p ->> 'name_mr', 80), ''),
    p ->> 'role',
    nullif(p ->> 'batting_style', ''),
    nullif(p ->> 'bowling_style', ''),
    private.clean_text(p ->> 'area', 80),
    private.clean_url(p ->> 'photo_url')
  )
  returning id into v_id;
  insert into public.player_contacts (player_id, phone) values (v_id, v_phone);
  return v_id;
end $$;

create or replace function public.register_team(p jsonb) returns uuid
language plpgsql security definer set search_path = public as $$
declare
  v_id uuid;
  v_phone text;
  v_name text := private.clean_text(p ->> 'name', 60);
  v_owner text := private.clean_text(p ->> 'owner_name', 80);
  v_color text;
begin
  if not (select team_registration_open from public.settings where id = 1) then
    raise exception 'REGISTRATION_CLOSED';
  end if;
  if v_name is null or v_owner is null then
    raise exception 'NAME_REQUIRED';
  end if;
  if not coalesce((p ->> 'agreed')::boolean, false) then
    raise exception 'TERMS_REQUIRED';
  end if;
  v_phone := private.clean_phone(p ->> 'phone');
  if exists (select 1 from public.team_contacts where phone = v_phone) then
    raise exception 'DUPLICATE_PHONE';
  end if;
  -- Each team gets its own colour automatically: the first one from this
  -- palette that no other team has yet (the admin can still change it).
  select c into v_color
    from unnest(array['#e11d48', '#2563eb', '#16a34a', '#ea580c', '#7c3aed',
                      '#0891b2', '#ca8a04', '#db2777', '#4f46e5', '#65a30d']) with ordinality as x(c, n)
   where c not in (select color from public.teams where status <> 'rejected')
   order by n limit 1;
  insert into public.teams (name, name_mr, owner_name, logo_url, color)
  values (
    v_name,
    coalesce(private.clean_text(p ->> 'name_mr', 60), ''),
    v_owner,
    private.clean_url(p ->> 'logo_url'),
    coalesce(v_color, '#475569')
  )
  returning id into v_id;
  insert into public.team_contacts (team_id, phone) values (v_id, v_phone);
  return v_id;
end $$;

-- ---------------------------------------------------------------------
-- Admin: PIN and settings
-- ---------------------------------------------------------------------

create or replace function public.admin_login(p_pin text) returns boolean
language plpgsql stable security definer set search_path = public, extensions as $$
begin
  return p_pin is not null and exists (
    select 1 from public.admin_secret where pin_hash = extensions.crypt(p_pin, pin_hash)
  );
end $$;

create or replace function public.admin_change_pin(p_pin text, p_new_pin text) returns void
language plpgsql security definer set search_path = public, extensions as $$
begin
  perform private.check_pin(p_pin);
  if p_new_pin is null or length(p_new_pin) < 6 then
    raise exception 'PIN_TOO_SHORT';
  end if;
  update public.admin_secret
     set pin_hash = extensions.crypt(p_new_pin, extensions.gen_salt('bf'))
   where id = 1;
end $$;

create or replace function public.admin_update_settings(p_pin text, p jsonb) returns void
language plpgsql security definer set search_path = public as $$
declare
  inc jsonb;
  i int;
begin
  perform private.check_pin(p_pin);
  inc := p -> 'increments';
  if inc is not null then
    if jsonb_typeof(inc) <> 'array' or jsonb_array_length(inc) = 0 then
      raise exception 'INVALID_INCREMENTS';
    end if;
    for i in 0 .. jsonb_array_length(inc) - 1 loop
      if coalesce((inc -> i ->> 'step')::int, 0) <= 0 then
        raise exception 'INVALID_INCREMENTS';
      end if;
      if (inc -> i ->> 'below') is null and i < jsonb_array_length(inc) - 1 then
        raise exception 'INVALID_INCREMENTS';
      end if;
    end loop;
    if (inc -> -1 ->> 'below') is not null then
      raise exception 'INVALID_INCREMENTS';
    end if;
  end if;
  update public.settings set
    league_name              = coalesce(private.clean_text(p ->> 'league_name', 60), league_name),
    league_name_mr           = coalesce(private.clean_text(p ->> 'league_name_mr', 60), league_name_mr),
    currency_label           = coalesce(private.clean_text(p ->> 'currency_label', 10), currency_label),
    team_purse               = coalesce((p ->> 'team_purse')::int, team_purse),
    base_price               = coalesce((p ->> 'base_price')::int, base_price),
    min_squad                = coalesce((p ->> 'min_squad')::int, min_squad),
    max_squad                = coalesce((p ->> 'max_squad')::int, max_squad),
    player_registration_open = coalesce((p ->> 'player_registration_open')::boolean, player_registration_open),
    team_registration_open   = coalesce((p ->> 'team_registration_open')::boolean, team_registration_open),
    increments               = coalesce(inc, increments)
  where id = 1;
end $$;

-- ---------------------------------------------------------------------
-- Admin: registrations
-- ---------------------------------------------------------------------

-- Every player and team, any status, with phone numbers.
create or replace function public.admin_list_registrations(p_pin text) returns jsonb
language plpgsql stable security definer set search_path = public as $$
begin
  perform private.check_pin(p_pin);
  return jsonb_build_object(
    'players', coalesce((
      select jsonb_agg(to_jsonb(p) || jsonb_build_object('phone', c.phone) order by p.created_at)
      from public.players p left join public.player_contacts c on c.player_id = p.id), '[]'::jsonb),
    'teams', coalesce((
      select jsonb_agg(to_jsonb(t) || jsonb_build_object('phone', c.phone) order by t.created_at)
      from public.teams t left join public.team_contacts c on c.team_id = t.id), '[]'::jsonb)
  );
end $$;

-- Edit or approve/reject a player. Only keys present in p are changed.
create or replace function public.admin_update_player(p_pin text, p_id uuid, p jsonb) returns void
language plpgsql security definer set search_path = public as $$
declare
  cur public.players;
  new_status text;
begin
  perform private.check_pin(p_pin);
  select * into cur from public.players where id = p_id for update;
  if not found then
    raise exception 'PLAYER_NOT_FOUND';
  end if;
  new_status := coalesce(p ->> 'status', cur.status);
  if new_status <> 'approved' and cur.auction_status = 'sold' then
    raise exception 'PLAYER_SOLD';
  end if;
  if new_status <> 'approved' and (select current_player_id from public.auction_state where id = 1) = p_id then
    raise exception 'PLAYER_ON_AUCTION';
  end if;
  update public.players set
    name          = coalesce(private.clean_text(p ->> 'name', 80), name),
    name_mr       = case when p ? 'name_mr' then coalesce(private.clean_text(p ->> 'name_mr', 80), '') else name_mr end,
    role          = coalesce(p ->> 'role', role),
    batting_style = case when p ? 'batting_style' then nullif(p ->> 'batting_style', '') else batting_style end,
    bowling_style = case when p ? 'bowling_style' then nullif(p ->> 'bowling_style', '') else bowling_style end,
    area          = case when p ? 'area' then private.clean_text(p ->> 'area', 80) else area end,
    status        = new_status,
    lot_no        = case when new_status = 'approved' and lot_no is null
                         then (select coalesce(max(lot_no), 0) + 1 from public.players)
                         else lot_no end
  where id = p_id;
end $$;

-- Edit or approve/reject a team. "purse": null resets to the league default.
create or replace function public.admin_update_team(p_pin text, p_id uuid, p jsonb) returns void
language plpgsql security definer set search_path = public as $$
declare
  new_status text;
begin
  perform private.check_pin(p_pin);
  if not exists (select 1 from public.teams where id = p_id) then
    raise exception 'TEAM_NOT_FOUND';
  end if;
  new_status := p ->> 'status';
  if new_status is not null and new_status <> 'approved' and (
       exists (select 1 from public.players where team_id = p_id)
       or exists (select 1 from public.auction_state where leading_team_id = p_id)) then
    raise exception 'TEAM_HAS_PLAYERS';
  end if;
  update public.teams set
    name       = coalesce(private.clean_text(p ->> 'name', 60), name),
    name_mr    = case when p ? 'name_mr' then coalesce(private.clean_text(p ->> 'name_mr', 60), '') else name_mr end,
    owner_name = coalesce(private.clean_text(p ->> 'owner_name', 80), owner_name),
    color      = coalesce(nullif(p ->> 'color', ''), color),
    purse      = case when p ? 'purse' then (p ->> 'purse')::int else purse end,
    status     = coalesce(new_status, status)
  where id = p_id;
end $$;

-- Random auction order for all approved players.
create or replace function public.admin_shuffle_lots(p_pin text) returns void
language plpgsql security definer set search_path = public as $$
begin
  perform private.check_pin(p_pin);
  with ordered as (
    select id, row_number() over (order by random()) as n
    from public.players
    where status = 'approved'
  )
  update public.players p set lot_no = o.n from ordered o where o.id = p.id;
end $$;

-- ---------------------------------------------------------------------
-- Admin: auction
-- ---------------------------------------------------------------------

-- Put a player under the hammer. Without p_player, takes the next available
-- approved player by lot number.
create or replace function public.admin_start_player(p_pin text, p_player uuid default null) returns uuid
language plpgsql security definer set search_path = public as $$
declare
  st public.auction_state;
  v_player uuid := p_player;
begin
  perform private.check_pin(p_pin);
  select * into st from public.auction_state where id = 1 for update;
  if st.current_player_id is not null then
    raise exception 'AUCTION_BUSY';
  end if;
  if v_player is null then
    select id into v_player
      from public.players
     where status = 'approved' and auction_status = 'available'
     order by lot_no nulls last, created_at
     limit 1;
    if v_player is null then
      raise exception 'NO_PLAYERS_LEFT';
    end if;
  elsif not exists (select 1 from public.players
                     where id = v_player and status = 'approved' and auction_status = 'available') then
    raise exception 'PLAYER_NOT_AVAILABLE';
  end if;
  delete from public.bids where player_id = v_player and round = st.round;
  update public.auction_state
     set phase = 'bidding', current_player_id = v_player, current_bid = null,
         leading_team_id = null, updated_at = now()
   where id = 1;
  return v_player;
end $$;

-- One bid for a team. Without p_amount the bid goes up by the next step;
-- with p_amount (a jump bid) it must be at least the next step.
create or replace function public.admin_bid(p_pin text, p_team uuid, p_amount int default null) returns int
language plpgsql security definer set search_path = public as $$
declare
  st public.auction_state;
  v_min int;
  v_amount int;
  v_reason text;
begin
  perform private.check_pin(p_pin);
  select * into st from public.auction_state where id = 1 for update;
  if st.phase = 'paused' then
    raise exception 'AUCTION_PAUSED';
  end if;
  if st.phase <> 'bidding' or st.current_player_id is null then
    raise exception 'NO_PLAYER_ON_AUCTION';
  end if;
  if not exists (select 1 from public.teams where id = p_team and status = 'approved') then
    raise exception 'TEAM_NOT_FOUND';
  end if;
  if st.leading_team_id = p_team then
    raise exception 'ALREADY_LEADING';
  end if;
  v_min := private.next_bid(st.current_bid);
  v_amount := coalesce(p_amount, v_min);
  if v_amount < v_min then
    raise exception 'BID_TOO_LOW';
  end if;
  v_reason := private.bid_block_reason(p_team, v_amount);
  if v_reason is not null then
    raise exception '%', v_reason;
  end if;
  insert into public.bids (player_id, team_id, amount, round)
  values (st.current_player_id, p_team, v_amount, st.round);
  update public.auction_state
     set current_bid = v_amount, leading_team_id = p_team, updated_at = now()
   where id = 1;
  return v_amount;
end $$;

create or replace function public.admin_undo_bid(p_pin text) returns void
language plpgsql security definer set search_path = public as $$
declare
  st public.auction_state;
  last_bid public.bids;
begin
  perform private.check_pin(p_pin);
  select * into st from public.auction_state where id = 1 for update;
  if st.current_player_id is null then
    raise exception 'NO_PLAYER_ON_AUCTION';
  end if;
  delete from public.bids
   where id = (select max(id) from public.bids
               where player_id = st.current_player_id and round = st.round);
  select * into last_bid from public.bids
   where player_id = st.current_player_id and round = st.round
   order by id desc limit 1;
  update public.auction_state
     set current_bid = last_bid.amount, leading_team_id = last_bid.team_id, updated_at = now()
   where id = 1;
end $$;

create or replace function public.admin_pause(p_pin text, p_paused boolean) returns void
language plpgsql security definer set search_path = public as $$
begin
  perform private.check_pin(p_pin);
  update public.auction_state
     set phase = case when p_paused then 'paused' else 'bidding' end, updated_at = now()
   where id = 1 and current_player_id is not null;
  if not found then
    raise exception 'NO_PLAYER_ON_AUCTION';
  end if;
end $$;

create or replace function public.admin_sell(p_pin text) returns void
language plpgsql security definer set search_path = public as $$
declare
  st public.auction_state;
  v_reason text;
begin
  perform private.check_pin(p_pin);
  select * into st from public.auction_state where id = 1 for update;
  if st.current_player_id is null then
    raise exception 'NO_PLAYER_ON_AUCTION';
  end if;
  if st.leading_team_id is null then
    raise exception 'NO_BIDS';
  end if;
  v_reason := private.bid_block_reason(st.leading_team_id, st.current_bid);
  if v_reason is not null then
    raise exception '%', v_reason;
  end if;
  update public.players
     set auction_status = 'sold', team_id = st.leading_team_id, sold_price = st.current_bid
   where id = st.current_player_id;
  insert into public.auction_log (event, player_id, team_id, amount)
  values ('sold', st.current_player_id, st.leading_team_id, st.current_bid);
  update public.auction_state
     set phase = 'idle', current_player_id = null, current_bid = null,
         leading_team_id = null, updated_at = now()
   where id = 1;
end $$;

create or replace function public.admin_mark_unsold(p_pin text) returns void
language plpgsql security definer set search_path = public as $$
declare
  st public.auction_state;
begin
  perform private.check_pin(p_pin);
  select * into st from public.auction_state where id = 1 for update;
  if st.current_player_id is null then
    raise exception 'NO_PLAYER_ON_AUCTION';
  end if;
  update public.players set auction_status = 'unsold' where id = st.current_player_id;
  insert into public.auction_log (event, player_id) values ('unsold', st.current_player_id);
  update public.auction_state
     set phase = 'idle', current_player_id = null, current_bid = null,
         leading_team_id = null, updated_at = now()
   where id = 1;
end $$;

-- Take the current player off the block with no result (back in the queue).
create or replace function public.admin_cancel_player(p_pin text) returns void
language plpgsql security definer set search_path = public as $$
declare
  st public.auction_state;
begin
  perform private.check_pin(p_pin);
  select * into st from public.auction_state where id = 1 for update;
  if st.current_player_id is not null then
    delete from public.bids where player_id = st.current_player_id and round = st.round;
  end if;
  update public.auction_state
     set phase = 'idle', current_player_id = null, current_bid = null,
         leading_team_id = null, updated_at = now()
   where id = 1;
end $$;

-- Undo a completed sale: the player goes back to the queue.
create or replace function public.admin_revert_sale(p_pin text, p_player uuid) returns void
language plpgsql security definer set search_path = public as $$
declare
  pl public.players;
begin
  perform private.check_pin(p_pin);
  perform 1 from public.auction_state where id = 1 for update;
  select * into pl from public.players where id = p_player for update;
  if not found or pl.auction_status = 'available' then
    raise exception 'PLAYER_NOT_SOLD';
  end if;
  update public.players
     set auction_status = 'available', team_id = null, sold_price = null
   where id = p_player;
  insert into public.auction_log (event, player_id, team_id, amount)
  values ('sale_reverted', p_player, pl.team_id, pl.sold_price);
end $$;

-- Unsold players become available again for a new round.
create or replace function public.admin_start_unsold_round(p_pin text) returns int
language plpgsql security definer set search_path = public as $$
declare
  n int;
begin
  perform private.check_pin(p_pin);
  perform 1 from public.auction_state where id = 1 and current_player_id is null for update;
  if not found then
    raise exception 'AUCTION_BUSY';
  end if;
  update public.players set auction_status = 'available'
   where status = 'approved' and auction_status = 'unsold';
  get diagnostics n = row_count;
  if n = 0 then
    raise exception 'NO_UNSOLD_PLAYERS';
  end if;
  update public.auction_state set round = round + 1, updated_at = now() where id = 1;
  return n;
end $$;

-- Wipe all auction results (after a dry run). p_confirm must be 'RESET'.
create or replace function public.admin_reset_auction(p_pin text, p_confirm text) returns void
language plpgsql security definer set search_path = public as $$
begin
  perform private.check_pin(p_pin);
  if p_confirm is distinct from 'RESET' then
    raise exception 'CONFIRM_REQUIRED';
  end if;
  perform 1 from public.auction_state where id = 1 for update;
  update public.players set auction_status = 'available', team_id = null, sold_price = null
   where auction_status <> 'available';
  delete from public.bids where true;
  delete from public.auction_log where true;
  update public.auction_state
     set phase = 'idle', round = 1, current_player_id = null, current_bid = null,
         leading_team_id = null, updated_at = now()
   where id = 1;
end $$;

-- ---------------------------------------------------------------------
-- Function permissions
-- ---------------------------------------------------------------------
revoke all on all functions in schema private from public;
revoke usage on schema private from public;
