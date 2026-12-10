export type Increment = { below: number | null; step: number };

export type Settings = {
  id: number;
  league_name: string;
  league_name_mr: string;
  currency_label: string;
  team_purse: number;
  min_squad: number;
  max_squad: number;
  player_registration_open: boolean;
  team_registration_open: boolean;
  increments: Increment[];
};

export type Category = {
  code: string;
  name: string;
  name_mr: string;
  base_price: number;
  sort_order: number;
};

export type Status = 'pending' | 'approved' | 'rejected';

export type Team = {
  id: string;
  name: string;
  name_mr: string;
  owner_name: string;
  logo_url: string | null;
  color: string;
  status: Status;
  purse: number | null;
  created_at: string;
  phone?: string; // admin only
};

export type Role = 'batter' | 'bowler' | 'all_rounder' | 'wicket_keeper';
export const ROLES: Role[] = ['batter', 'bowler', 'all_rounder', 'wicket_keeper'];
export const BOWLING_STYLES = ['none', 'right_fast', 'right_spin', 'left_fast', 'left_spin'] as const;

export type Player = {
  id: string;
  name: string;
  name_mr: string;
  role: Role;
  batting_style: 'right' | 'left' | null;
  bowling_style: (typeof BOWLING_STYLES)[number] | null;
  area: string | null;
  photo_url: string | null;
  category_code: string | null;
  status: Status;
  auction_status: 'available' | 'sold' | 'unsold';
  team_id: string | null;
  sold_price: number | null;
  lot_no: number | null;
  created_at: string;
  phone?: string; // admin only
};

export type AuctionState = {
  id: number;
  phase: 'idle' | 'bidding' | 'paused';
  round: number;
  current_player_id: string | null;
  current_bid: number | null;
  leading_team_id: string | null;
  updated_at: string;
};

export type Bid = {
  id: number;
  player_id: string;
  team_id: string;
  amount: number;
  round: number;
  created_at: string;
};

export type LogEntry = {
  id: number;
  event: 'sold' | 'unsold' | 'sale_reverted';
  player_id: string | null;
  team_id: string | null;
  amount: number | null;
  created_at: string;
};

export type League = {
  settings: Settings;
  categories: Category[];
  teams: Team[];
  players: Player[];
  state: AuctionState;
  bids: Bid[];
  log: LogEntry[];
};
