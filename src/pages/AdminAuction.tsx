import { useEffect, useState } from 'react';
import { Avatar, TeamBadge, money } from '../components';
import { BidHistory, Stage, playerById, teamById } from '../auction';
import { useT } from '../lib/i18n';
import { basePrice, blockReason, nextBid, teamBudget } from '../lib/rules';
import { rpc } from '../lib/supabase';
import type { League } from '../lib/types';
import type { AdminProps } from './Admin';

export default function AdminAuction({ league, pin, run }: AdminProps & { league: League }) {
  const { t, nm } = useT();
  const st = league.state;
  const player = playerById(league, st.current_player_id);
  const leader = teamById(league, st.leading_team_id);
  const [pick, setPick] = useState('');
  const [jump, setJump] = useState('');

  const teams = league.teams.filter((tm) => tm.status === 'approved');
  const approved = league.players.filter((p) => p.status === 'approved');
  const queue = approved
    .filter((p) => p.auction_status === 'available' && p.id !== st.current_player_id)
    .sort((a, b) => {
      const ca = league.categories.find((c) => c.code === a.category_code)?.sort_order ?? 0;
      const cb = league.categories.find((c) => c.code === b.category_code)?.sort_order ?? 0;
      return ca - cb || (a.lot_no ?? 1e9) - (b.lot_no ?? 1e9);
    });
  const unsoldCount = approved.filter((p) => p.auction_status === 'unsold').length;
  const step = player ? nextBid(league, st.current_bid, basePrice(league, player.category_code)) : 0;
  const jumpAmount = Number(jump) || 0;

  useEffect(() => setJump(''), [st.current_player_id]);

  const bid = (teamId: string) =>
    run(async () => {
      await rpc('admin_bid', { p_pin: pin, p_team: teamId, p_amount: jumpAmount > 0 ? jumpAmount : null });
      setJump('');
    });

  // Keyboard: 1–9 bid for the team in that position, U = undo.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (!player || st.phase !== 'bidding') return;
      const tag = (e.target as HTMLElement).tagName;
      if (tag === 'INPUT' || tag === 'SELECT' || tag === 'TEXTAREA' || e.ctrlKey || e.metaKey || e.altKey) return;
      const n = Number(e.key);
      if (n >= 1 && n <= teams.length) bid(teams[n - 1].id);
      if (e.key.toLowerCase() === 'u') run(() => rpc('admin_undo_bid', { p_pin: pin }));
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });

  return (
    <div className="admin-grid">
      <div className="admin-main">
        <Stage league={league} />

        {player ? (
          <>
            <div className="card">
              <div className="row between center-y wrap">
                <h3>{t('adm.tapToBid')}</h3>
                <label className="jump">
                  <span className="muted">{t('adm.jump')}</span>
                  <input
                    type="number"
                    inputMode="numeric"
                    min={step}
                    step={1}
                    placeholder={String(step)}
                    value={jump}
                    onChange={(e) => setJump(e.target.value)}
                  />
                </label>
              </div>
              <div className="bid-buttons">
                {teams.map((team, i) => {
                  const amount = jumpAmount > 0 ? Math.max(jumpAmount, step) : step;
                  const reason = st.phase === 'paused' ? 'AUCTION_PAUSED' : blockReason(league, team, amount);
                  const b = teamBudget(league, team);
                  return (
                    <button
                      key={team.id}
                      className={`bid-btn ${st.leading_team_id === team.id ? 'leading' : ''}`}
                      style={{ ['--team' as string]: team.color }}
                      disabled={!!reason}
                      onClick={() => bid(team.id)}
                      title={reason ? t(`err.${reason}` as 'err.UNKNOWN') : ''}
                    >
                      <span className="key">{i + 1}</span>
                      <TeamBadge team={team} size={24} />
                      <span className="bid-next">{money(league, amount)}</span>
                      <small className="muted">
                        {t('auc.purseLeft')} {money(league, b.left)} · {b.squad}/{league.settings.max_squad}
                      </small>
                      {reason && <small className="reason">{t(`err.${reason}` as 'err.UNKNOWN')}</small>}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="action-bar">
              <button
                className="btn success big"
                disabled={!leader}
                onClick={() =>
                  run(
                    () => rpc('admin_sell', { p_pin: pin }),
                    t('adm.sellConfirm', { player: nm(player), team: nm(leader), amount: money(league, st.current_bid) }),
                  )
                }
              >
                {t('adm.sell')}
              </button>
              <button
                className="btn danger big"
                onClick={() => run(() => rpc('admin_mark_unsold', { p_pin: pin }), t('adm.unsoldConfirm', { player: nm(player) }))}
              >
                {t('adm.unsold')}
              </button>
              <button className="btn" disabled={!leader} onClick={() => run(() => rpc('admin_undo_bid', { p_pin: pin }))}>
                ↶ {t('adm.undo')}
              </button>
              <button className="btn" onClick={() => run(() => rpc('admin_pause', { p_pin: pin, p_paused: st.phase !== 'paused' }))}>
                {st.phase === 'paused' ? t('adm.resume') : t('adm.pause')}
              </button>
              <button className="btn ghost" onClick={() => run(() => rpc('admin_cancel_player', { p_pin: pin }))}>
                {t('adm.putBack')}
              </button>
            </div>
            <BidHistory league={league} />
          </>
        ) : (
          <div className="card">
            <div className="row wrap center-y">
              <button
                className="btn primary big"
                disabled={queue.length === 0}
                onClick={() => run(() => rpc('admin_start_player', { p_pin: pin }))}
              >
                {t('adm.next')} →
              </button>
              <span className="muted">
                {t('adm.queue')}: {queue.length}
              </span>
              {queue.length === 0 && unsoldCount > 0 && (
                <button
                  className="btn"
                  onClick={() =>
                    run(() => rpc('admin_start_unsold_round', { p_pin: pin }), t('adm.unsoldRoundConfirm', { n: unsoldCount }))
                  }
                >
                  {t('adm.unsoldRound')} ({unsoldCount})
                </button>
              )}
            </div>
            {queue.length > 0 && (
              <div className="row wrap center-y" style={{ marginTop: 12 }}>
                <select value={pick} onChange={(e) => setPick(e.target.value)}>
                  <option value="">{t('adm.pick')}</option>
                  {queue.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.category_code} · {p.lot_no ?? ''} · {nm(p)}
                    </option>
                  ))}
                </select>
                <button
                  className="btn"
                  disabled={!pick}
                  onClick={() => run(() => rpc('admin_start_player', { p_pin: pin, p_player: pick })).then(() => setPick(''))}
                >
                  {t('adm.start')}
                </button>
              </div>
            )}
          </div>
        )}
      </div>

      <aside className="admin-side">
        <div className="card">
          <h3>{t('adm.recent')}</h3>
          <ul className="recent">
            {league.log.filter((l) => l.event !== 'sale_reverted').slice(0, 12).map((l) => {
              const p = playerById(league, l.player_id);
              const tm = teamById(league, l.team_id);
              if (!p) return null;
              const current = l.event === 'sold' ? p.auction_status === 'sold' && p.team_id === l.team_id : p.auction_status === 'unsold';
              return (
                <li key={l.id} className={current ? '' : 'stale'}>
                  <Avatar player={p} size={28} />
                  <span className="grow">
                    {nm(p)}
                    <br />
                    <small className="muted">
                      {l.event === 'sold' && tm ? `${nm(tm)} · ${money(league, l.amount)}` : t('auc.unsold')}
                    </small>
                  </span>
                  {current && !st.current_player_id && (
                    <button
                      className="btn ghost small"
                      onClick={() => run(() => rpc('admin_revert_sale', { p_pin: pin, p_player: p.id }), t('adm.revertConfirm', { player: nm(p) }))}
                    >
                      {t('adm.revert')}
                    </button>
                  )}
                </li>
              );
            })}
          </ul>
        </div>
        <ShareLinks />
      </aside>
    </div>
  );
}

function ShareLinks() {
  const { t } = useT();
  const base = window.location.href.split('#')[0];
  const links: [string, string][] = [
    [t('adm.linkLive'), base + '#/live'],
    [t('adm.linkPlayer'), base + '#/register/player'],
    [t('adm.linkTeam'), base + '#/register/team'],
    [t('adm.linkAdmin'), base + '#/admin'],
  ];
  const [copied, setCopied] = useState('');
  return (
    <div className="card">
      <h3>{t('adm.links')}</h3>
      <ul className="links">
        {links.map(([label, url]) => (
          <li key={url}>
            <small className="muted">{label}</small>
            <div className="row center-y">
              <code className="grow">{url}</code>
              <button
                className="btn ghost small"
                onClick={() => {
                  navigator.clipboard?.writeText(url);
                  setCopied(url);
                }}
              >
                {copied === url ? t('adm.copied') : t('adm.copy')}
              </button>
            </div>
          </li>
        ))}
      </ul>
    </div>
  );
}
