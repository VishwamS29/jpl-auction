import { useCallback, useEffect, useRef, useState } from 'react';
import { supabase } from './supabase';
import type { AuctionState, Bid, Category, League, LogEntry, Player, Settings, Team } from './types';

const PLAYER_COLUMNS =
  'id,name,name_mr,role,batting_style,bowling_style,area,photo_url,category_code,status,auction_status,team_id,sold_price,lot_no,created_at';
const TEAM_COLUMNS = 'id,name,name_mr,owner_name,logo_url,color,status,purse,created_at';

export async function fetchLeague(): Promise<League> {
  const [settings, categories, teams, players, state, bids, log] = await Promise.all([
    supabase.from('settings').select('*').eq('id', 1).single(),
    supabase.from('categories').select('*').order('sort_order'),
    supabase.from('teams').select(TEAM_COLUMNS).order('name'),
    supabase.from('players').select(PLAYER_COLUMNS).order('lot_no', { nullsFirst: false }),
    supabase.from('auction_state').select('*').eq('id', 1).single(),
    supabase.from('bids').select('*').order('id', { ascending: false }).limit(200),
    supabase.from('auction_log').select('*').order('id', { ascending: false }).limit(200),
  ]);
  const failed = [settings, categories, teams, players, state, bids, log].find((r) => r.error);
  if (failed?.error) throw new Error(failed.error.message);
  return {
    settings: settings.data as Settings,
    categories: (categories.data ?? []) as Category[],
    teams: (teams.data ?? []) as Team[],
    players: (players.data ?? []) as Player[],
    state: state.data as AuctionState,
    bids: (bids.data ?? []) as Bid[],
    log: (log.data ?? []) as LogEntry[],
  };
}

const TABLES = ['settings', 'categories', 'teams', 'players', 'auction_state', 'bids', 'auction_log'];

/** Loads the whole league and keeps it live. Any change in the database
 *  triggers a refetch (the data is small: <100 players, <8 teams). A slow
 *  poll covers phones that drop the realtime connection. */
export function useLeague() {
  const [league, setLeague] = useState<League | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [online, setOnline] = useState(true);
  const timer = useRef<number | undefined>(undefined);

  const reload = useCallback(async () => {
    try {
      const data = await fetchLeague();
      setLeague(data);
      setError(null);
      setOnline(true);
    } catch (e) {
      setError((e as Error).message);
      setOnline(false);
    }
  }, []);

  const scheduleReload = useCallback(() => {
    window.clearTimeout(timer.current);
    timer.current = window.setTimeout(reload, 120);
  }, [reload]);

  useEffect(() => {
    reload();
    let channel = supabase.channel('league-' + Math.random().toString(36).slice(2));
    for (const table of TABLES) {
      channel = channel.on('postgres_changes', { event: '*', schema: 'public', table }, scheduleReload);
    }
    channel.subscribe((status) => {
      if (status === 'SUBSCRIBED') scheduleReload();
      if (status === 'CHANNEL_ERROR' || status === 'TIMED_OUT') setOnline(false);
    });
    const poll = window.setInterval(reload, 15000);
    const onVisible = () => document.visibilityState === 'visible' && reload();
    document.addEventListener('visibilitychange', onVisible);
    return () => {
      supabase.removeChannel(channel);
      window.clearInterval(poll);
      window.clearTimeout(timer.current);
      document.removeEventListener('visibilitychange', onVisible);
    };
  }, [reload, scheduleReload]);

  return { league, error, online, reload };
}
