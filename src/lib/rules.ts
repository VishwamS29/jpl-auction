// Client-side copy of the bidding rules in supabase/schema.sql, used to grey
// out buttons and show reasons. The database enforces the same rules, so a
// stale screen can never place an invalid bid.
import type { League, Team } from './types';

export function nextBid(league: League, current: number | null, base: number): number {
  if (current == null) return base;
  for (const inc of league.settings.increments) {
    if (inc.below == null || current < inc.below) return current + inc.step;
  }
  const last = league.settings.increments[league.settings.increments.length - 1];
  return current + (last?.step ?? 1);
}

export type Budget = { purse: number; spent: number; left: number; squad: number; maxBid: number };

export function teamBudget(league: League, team: Team): Budget {
  const purse = team.purse ?? league.settings.team_purse;
  const bought = league.players.filter((p) => p.team_id === team.id && p.auction_status === 'sold');
  const spent = bought.reduce((sum, p) => sum + (p.sold_price ?? 0), 0);
  const squad = bought.length;
  const left = purse - spent;
  const minBase = league.categories.length ? Math.min(...league.categories.map((c) => c.base_price)) : 0;
  const need = Math.max(league.settings.min_squad - (squad + 1), 0);
  const maxBid = squad >= league.settings.max_squad ? 0 : Math.max(left - need * minBase, 0);
  return { purse, spent, left, squad, maxBid };
}

export type BlockReason = 'SQUAD_FULL' | 'OVER_PURSE' | 'RESERVE' | 'ALREADY_LEADING' | null;

export function blockReason(league: League, team: Team, amount: number): BlockReason {
  const b = teamBudget(league, team);
  if (league.state.leading_team_id === team.id) return 'ALREADY_LEADING';
  if (b.squad >= league.settings.max_squad) return 'SQUAD_FULL';
  if (amount > b.left) return 'OVER_PURSE';
  if (amount > b.maxBid) return 'RESERVE';
  return null;
}

export function basePrice(league: League, categoryCode: string | null): number {
  return league.categories.find((c) => c.code === categoryCode)?.base_price ?? 0;
}
