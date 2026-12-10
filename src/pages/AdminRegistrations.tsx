import { useCallback, useEffect, useState } from 'react';
import { Avatar, PlayerMeta, money } from '../components';
import { useT } from '../lib/i18n';
import { rpc } from '../lib/supabase';
import { ROLES, type League, type Player, type Status, type Team } from '../lib/types';
import type { AdminProps } from './Admin';

type Regs = { players: Player[]; teams: Team[] };

export default function AdminRegistrations({ league, pin, run }: AdminProps & { league: League }) {
  const { t } = useT();
  const [regs, setRegs] = useState<Regs | null>(null);
  const [status, setStatus] = useState<Status>('pending');
  const [q, setQ] = useState('');

  const load = useCallback(async () => {
    try {
      setRegs(await rpc<Regs>('admin_list_registrations', { p_pin: pin }));
    } catch {
      /* shown on next action */
    }
  }, [pin]);

  // New registrations are pending, so the public live feed does not see
  // them; poll while this tab is open.
  useEffect(() => {
    load();
    const id = window.setInterval(load, 20000);
    return () => window.clearInterval(id);
  }, [load, league]);

  const act = async (fn: () => Promise<unknown>, confirmText?: string) => {
    if (await run(fn, confirmText)) await load();
  };

  if (!regs) return <p className="muted pad">{t('common.loading')}</p>;

  const count = (list: { status: Status }[], s: Status) => list.filter((x) => x.status === s).length;
  const match = (s: string) => s.toLowerCase().includes(q.toLowerCase());
  const players = regs.players.filter(
    (p) => p.status === status && (!q || match(p.name) || match(p.name_mr) || (p.phone ?? '').includes(q)),
  );
  const teams = regs.teams.filter((tm) => tm.status === status);

  return (
    <div className="stack">
      <div className="row wrap between center-y">
        <div className="tabs small" role="tablist">
          {(['pending', 'approved', 'rejected'] as Status[]).map((s) => (
            <button key={s} className={status === s ? 'on' : ''} onClick={() => setStatus(s)}>
              {t(`adm.${s}`)} ({count(regs.players, s) + count(regs.teams, s)})
            </button>
          ))}
        </div>
        <div className="row center-y">
          <input className="search" placeholder={t('common.search')} value={q} onChange={(e) => setQ(e.target.value)} />
          <button className="btn ghost small" onClick={() => act(() => rpc('admin_shuffle_lots', { p_pin: pin }), t('adm.shuffleConfirm'))}>
            {t('adm.shuffle')}
          </button>
        </div>
      </div>

      <section className="card">
        <h3>
          {t('adm.teamsSection')} ({teams.length})
        </h3>
        {teams.length === 0 && <p className="muted">{t('adm.noPlayersYet')}</p>}
        <ul className="reg-list">
          {teams.map((tm) => (
            <TeamRow key={tm.id} team={tm} league={league} pin={pin} act={act} />
          ))}
        </ul>
      </section>

      <section className="card">
        <h3>
          {t('adm.playersSection')} ({players.length})
        </h3>
        {players.length === 0 && <p className="muted">{t('adm.noPlayersYet')}</p>}
        <ul className="reg-list">
          {players.map((p) => (
            <PlayerRow key={p.id} player={p} league={league} pin={pin} act={act} />
          ))}
        </ul>
      </section>
    </div>
  );
}

type RowProps = { league: League; pin: string; act: (fn: () => Promise<unknown>, c?: string) => Promise<void> };

function StatusButtons({ status, onSet, canApprove = true }: { status: Status; onSet: (s: Status) => void; canApprove?: boolean }) {
  const { t } = useT();
  return (
    <div className="row">
      {status !== 'approved' && (
        <button className="btn success small" disabled={!canApprove} onClick={() => onSet('approved')}>
          {t('adm.approve')}
        </button>
      )}
      {status !== 'rejected' && (
        <button className="btn danger small" onClick={() => onSet('rejected')}>
          {t('adm.reject')}
        </button>
      )}
      {status !== 'pending' && (
        <button className="btn ghost small" onClick={() => onSet('pending')}>
          {t('adm.restore')}
        </button>
      )}
    </div>
  );
}

function PlayerRow({ player: p, league, pin, act }: RowProps & { player: Player }) {
  const { t, nm } = useT();
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState({ name: p.name, name_mr: p.name_mr, role: p.role, area: p.area ?? '' });
  const update = (fields: Record<string, unknown>) => act(() => rpc('admin_update_player', { p_pin: pin, p_id: p.id, p: fields }));

  return (
    <li className="reg-row">
      <a href={p.photo_url ?? undefined} target="_blank" rel="noreferrer">
        <Avatar player={p} size={56} />
      </a>
      <div className="grow">
        {editing ? (
          <div className="edit-grid">
            <input value={draft.name} onChange={(e) => setDraft({ ...draft, name: e.target.value })} />
            <input value={draft.name_mr} onChange={(e) => setDraft({ ...draft, name_mr: e.target.value })} />
            <select value={draft.role} onChange={(e) => setDraft({ ...draft, role: e.target.value as Player['role'] })}>
              {ROLES.map((r) => (
                <option key={r} value={r}>
                  {t(`role.${r}`)}
                </option>
              ))}
            </select>
            <input value={draft.area} placeholder={t('reg.area')} onChange={(e) => setDraft({ ...draft, area: e.target.value })} />
            <div className="row">
              <button className="btn primary small" onClick={() => update(draft).then(() => setEditing(false))}>
                {t('common.save')}
              </button>
              <button className="btn ghost small" onClick={() => setEditing(false)}>
                {t('common.cancel')}
              </button>
            </div>
          </div>
        ) : (
          <>
            <strong>{p.name}</strong> {p.name_mr && <span className="muted">· {p.name_mr}</span>}
            <div>
              <PlayerMeta player={p} />
              {p.area ? <span className="muted"> · {p.area}</span> : null}
            </div>
            <div className="row center-y wrap">
              <a href={`tel:${p.phone}`}>{p.phone}</a>
              {p.auction_status === 'sold' && <span className="tag">{t('auc.sold')} · {money(league, p.sold_price)}</span>}
              {p.lot_no && p.status === 'approved' && (
                <span className="tag muted">
                  {t('auc.lot')} {p.lot_no}
                </span>
              )}
              <button className="link" onClick={() => setEditing(true)}>
                {t('adm.edit')}
              </button>
            </div>
          </>
        )}
      </div>
      <div className="reg-actions">
        <select
          value={p.category_code ?? ''}
          onChange={(e) => update({ category_code: e.target.value })}
          aria-label={t('auc.category')}
        >
          <option value="">{t('auc.category')}…</option>
          {league.categories.map((c) => (
            <option key={c.code} value={c.code}>
              {nm(c)} · {money(league, c.base_price)}
            </option>
          ))}
        </select>
        <StatusButtons status={p.status} canApprove={!!p.category_code} onSet={(s) => update({ status: s })} />
      </div>
    </li>
  );
}

function TeamRow({ team: tm, league, pin, act }: RowProps & { team: Team }) {
  const { t } = useT();
  const [purse, setPurse] = useState(tm.purse?.toString() ?? '');
  const update = (fields: Record<string, unknown>) => act(() => rpc('admin_update_team', { p_pin: pin, p_id: tm.id, p: fields }));
  return (
    <li className="reg-row">
      {tm.logo_url ? (
        <img className="avatar" src={tm.logo_url} alt="" style={{ width: 56, height: 56 }} />
      ) : (
        <span className="avatar" style={{ width: 56, height: 56, background: tm.color }} />
      )}
      <div className="grow">
        <strong>{tm.name}</strong> {tm.name_mr && <span className="muted">· {tm.name_mr}</span>}
        <div className="muted">{tm.owner_name}</div>
        <a href={`tel:${tm.phone}`}>{tm.phone}</a>
      </div>
      <div className="reg-actions">
        <div className="row center-y">
          <input type="color" className="color small" value={tm.color} onChange={(e) => update({ color: e.target.value })} />
          <input
            className="purse"
            type="number"
            min={1}
            placeholder={`${t('adm.purseDefault')} (${money(league, league.settings.team_purse)})`}
            value={purse}
            onChange={(e) => setPurse(e.target.value)}
            onBlur={() => {
              const v = purse === '' ? null : Number(purse);
              if (v !== tm.purse) update({ purse: v });
            }}
            aria-label={t('adm.purse')}
          />
        </div>
        <StatusButtons status={tm.status} onSet={(s) => update({ status: s })} />
      </div>
    </li>
  );
}
