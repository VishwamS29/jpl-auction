// Pieces shared by the live view and the admin console.
import { useState } from 'react';
import { Avatar, PlayerMeta, TeamBadge, money } from './components';
import { useT } from './lib/i18n';
import { teamBudget } from './lib/rules';
import type { League, Player, Team } from './lib/types';

export function teamById(league: League, id: string | null) {
  return league.teams.find((t) => t.id === id) ?? null;
}
export function playerById(league: League, id: string | null) {
  return league.players.find((p) => p.id === id) ?? null;
}

/** The player on the block, the current bid and who is leading. */
export function Stage({ league, big = false }: { league: League; big?: boolean }) {
  const { t, nm } = useT();
  const st = league.state;
  const player = playerById(league, st.current_player_id);
  const leader = teamById(league, st.leading_team_id);

  if (!player) {
    const last = league.log.find((l) => l.event !== 'sale_reverted');
    const lp = last && playerById(league, last.player_id);
    const lt = last && teamById(league, last.team_id);
    return (
      <section className={`stage idle ${big ? 'big' : ''}`}>
        <p className="stage-wait">{t('auc.waiting')}</p>
        {last && lp && (
          <div className="last-sale">
            <span className="eyebrow">{t('auc.lastSale')}</span>
            <div className="row center-y">
              <Avatar player={lp} size={44} />
              <strong>{nm(lp)}</strong>
              {last.event === 'sold' && lt ? (
                <span>
                  → <TeamBadge team={lt} size={22} /> · <strong>{money(league, last.amount)}</strong>
                </span>
              ) : (
                <span className="tag muted">{t('auc.unsold')}</span>
              )}
            </div>
          </div>
        )}
      </section>
    );
  }

  return (
    <section className={`stage ${big ? 'big' : ''}`} style={leader ? { ['--lead' as string]: leader.color } : undefined}>
      <div className="stage-player">
        <Avatar player={player} size={big ? 168 : 112} />
        <div>
          <div className="row center-y wrap">
            {player.lot_no && (
              <span className="tag muted">
                {t('auc.lot')} {player.lot_no}
              </span>
            )}
            {st.round > 1 && (
              <span className="tag muted">
                {t('auc.round')} {st.round}
              </span>
            )}
            {st.phase === 'paused' && <span className="tag warn">{t('auc.paused')}</span>}
          </div>
          <h2 className="stage-name">{nm(player)}</h2>
          <PlayerMeta player={player} />
          {player.area && <div className="muted">{player.area}</div>}
          <div className="muted small-gap">
            {t('auc.basePrice')}: {money(league, league.settings.base_price)}
          </div>
        </div>
      </div>
      <div className="stage-bid">
        <span className="eyebrow">{t('auc.currentBid')}</span>
        <div className="bid-amount" key={st.current_bid ?? 0}>
          {st.current_bid != null ? money(league, st.current_bid) : '—'}
        </div>
        <div className="bid-leader">
          {leader ? (
            <>
              <span className="muted">{t('auc.leading')}</span> <TeamBadge team={leader} size={big ? 36 : 26} />
            </>
          ) : (
            <span className="muted">{t('auc.noBids')}</span>
          )}
        </div>
      </div>
    </section>
  );
}

/** Purse, squad and max bid of every team; tap a team to see its squad. */
export function TeamsBoard({ league }: { league: League }) {
  const { t, nm } = useT();
  const [open, setOpen] = useState<string | null>(null);
  const teams = league.teams.filter((tm) => tm.status === 'approved');
  return (
    <div className="teams-board">
      {teams.map((team) => {
        const b = teamBudget(league, team);
        const squad = league.players.filter((p) => p.team_id === team.id && p.auction_status === 'sold');
        const leading = league.state.leading_team_id === team.id;
        return (
          <div key={team.id} className={`team-card ${leading ? 'leading' : ''}`} style={{ ['--team' as string]: team.color }}>
            <button className="team-card-head" onClick={() => setOpen(open === team.id ? null : team.id)}>
              <TeamBadge team={team} />
              <span className="team-stats">
                <span>
                  <small>{t('auc.purseLeft')}</small>
                  <b>{money(league, b.left)}</b>
                </span>
                <span>
                  <small>{t('auc.squad')}</small>
                  <b>
                    {b.squad}/{league.settings.max_squad}
                  </b>
                </span>
                <span>
                  <small>{t('auc.maxBid')}</small>
                  <b>{money(league, b.maxBid)}</b>
                </span>
              </span>
              <Meter
                label={t('auc.squad')}
                value={b.squad}
                max={league.settings.max_squad}
                mark={league.settings.min_squad}
                markLabel={t('auc.minSquadMark', { n: league.settings.min_squad })}
              />
            </button>
            {open === team.id && (
              <ul className="squad">
                {squad.length === 0 && <li className="muted">{t('auc.emptySquad')}</li>}
                {squad.map((p) => (
                  <li key={p.id}>
                    <Avatar player={p} size={28} />
                    <span>{nm(p)}</span>
                    <span className="muted">{t(`role.${p.role}`)}</span>
                    <b>{money(league, p.sold_price)}</b>
                  </li>
                ))}
              </ul>
            )}
          </div>
        );
      })}
    </div>
  );
}

export function PlayerList({ league, players, showTeam }: { league: League; players: Player[]; showTeam?: boolean }) {
  const { t, nm } = useT();
  if (players.length === 0) return <p className="muted pad">{t('adm.noPlayersYet')}</p>;
  return (
    <ul className="player-list">
      {players.map((p) => {
        const team = teamById(league, p.team_id);
        return (
          <li key={p.id}>
            <Avatar player={p} size={36} />
            <div className="grow">
              <div>{nm(p)}</div>
              <small className="muted">
                {t(`role.${p.role}`)}
              </small>
            </div>
            {showTeam && team ? (
              <div className="right">
                <TeamBadge team={team} size={20} />
                <div>
                  <b>{money(league, p.sold_price)}</b>
                </div>
              </div>
            ) : (
              p.auction_status === 'unsold' && <span className="tag muted">{t('auc.unsold')}</span>
            )}
          </li>
        );
      })}
    </ul>
  );
}

export function BidHistory({ league }: { league: League }) {
  const { t } = useT();
  const bids = league.bids.filter(
    (b) => b.player_id === league.state.current_player_id && b.round === league.state.round,
  );
  if (!bids.length) return null;
  return (
    <div className="bid-history">
      <span className="eyebrow">{t('auc.bidHistory')}</span>
      <ol>
        {bids.slice(0, 8).map((b) => {
          const team = teamById(league, b.team_id) as Team | null;
          return (
            <li key={b.id}>
              {team && <TeamBadge team={team} size={18} />} <b>{money(league, b.amount)}</b>
            </li>
          );
        })}
      </ol>
    </div>
  );
}

/** Thin progress bar, with an optional marker (e.g. the minimum squad). */
function Meter({ label, value, max, mark, markLabel }: { label: string; value: number; max: number; mark?: number; markLabel?: string }) {
  const pct = (n: number) => `${Math.min(100, Math.max(0, (n / Math.max(max, 1)) * 100))}%`;
  return (
    <span className="meter" role="meter" aria-label={label} aria-valuenow={value} aria-valuemin={0} aria-valuemax={max}>
      <span className="meter-fill" style={{ width: pct(value) }} />
      {mark != null && <span className="meter-mark" style={{ left: pct(mark) }} title={markLabel} />}
    </span>
  );
}
