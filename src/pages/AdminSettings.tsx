import { useEffect, useState } from 'react';
import { money } from '../components';
import { useT } from '../lib/i18n';
import { rpc } from '../lib/supabase';
import type { Category, Increment, League } from '../lib/types';
import type { AdminProps } from './Admin';

export default function AdminSettings({
  league,
  pin,
  run,
  onPinChange,
}: AdminProps & { league: League; onPinChange: (pin: string) => void }) {
  const { t } = useT();
  const s = league.settings;
  const [f, setF] = useState(s);
  const [saved, setSaved] = useState(false);
  const [newPin, setNewPin] = useState('');
  const [pinDone, setPinDone] = useState(false);

  // Pick up changes made elsewhere, unless the form has unsaved edits.
  const dirty = JSON.stringify(f) !== JSON.stringify(s);
  useEffect(() => {
    if (!dirty) setF(s);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [s]);

  const num = (k: 'team_purse' | 'min_squad' | 'max_squad') => (e: { target: { value: string } }) =>
    setF({ ...f, [k]: Number(e.target.value) });
  const setInc = (i: number, patch: Partial<Increment>) =>
    setF({ ...f, increments: f.increments.map((x, j) => (j === i ? { ...x, ...patch } : x)) });

  async function save() {
    const ok = await run(() => rpc('admin_update_settings', { p_pin: pin, p: f }));
    if (ok) {
      setSaved(true);
      window.setTimeout(() => setSaved(false), 2000);
    }
  }

  return (
    <div className="settings-grid">
      <section className="card form">
        <h3>{t('adm.league')}</h3>
        <label className="field">
          <span className="label">{t('adm.leagueName')}</span>
          <input value={f.league_name} onChange={(e) => setF({ ...f, league_name: e.target.value })} />
        </label>
        <label className="field">
          <span className="label">{t('adm.leagueNameMr')}</span>
          <input value={f.league_name_mr} onChange={(e) => setF({ ...f, league_name_mr: e.target.value })} />
        </label>
        <div className="row wrap">
          <label className="field">
            <span className="label">{t('adm.currency')}</span>
            <input value={f.currency_label} onChange={(e) => setF({ ...f, currency_label: e.target.value })} />
          </label>
          <label className="field">
            <span className="label">{t('adm.teamPurse')}</span>
            <input type="number" min={1} value={f.team_purse} onChange={num('team_purse')} />
          </label>
        </div>
        <div className="row wrap">
          <label className="field">
            <span className="label">{t('adm.minSquad')}</span>
            <input type="number" min={1} value={f.min_squad} onChange={num('min_squad')} />
          </label>
          <label className="field">
            <span className="label">{t('adm.maxSquad')}</span>
            <input type="number" min={f.min_squad} value={f.max_squad} onChange={num('max_squad')} />
          </label>
        </div>
        <label className="check">
          <input
            type="checkbox"
            checked={f.player_registration_open}
            onChange={(e) => setF({ ...f, player_registration_open: e.target.checked })}
          />
          {t('adm.playerRegOpen')}
        </label>
        <label className="check">
          <input
            type="checkbox"
            checked={f.team_registration_open}
            onChange={(e) => setF({ ...f, team_registration_open: e.target.checked })}
          />
          {t('adm.teamRegOpen')}
        </label>

        <h3>{t('adm.increments')}</h3>
        <ul className="inc-list">
          {f.increments.map((inc, i) => {
            const last = i === f.increments.length - 1;
            return (
              <li key={i} className="row center-y wrap">
                {last ? (
                  <span className="muted">{t('adm.incAbove')}</span>
                ) : (
                  <>
                    <span className="muted">{t('adm.incBelow')}</span>
                    <input type="number" min={1} value={inc.below ?? ''} onChange={(e) => setInc(i, { below: Number(e.target.value) })} />
                  </>
                )}
                <span className="muted">{t('adm.incStep')}</span>
                <input type="number" min={1} value={inc.step} onChange={(e) => setInc(i, { step: Number(e.target.value) })} />
                {!last && (
                  <button
                    className="btn ghost small"
                    onClick={() => setF({ ...f, increments: f.increments.filter((_, j) => j !== i) })}
                  >
                    ✕
                  </button>
                )}
              </li>
            );
          })}
        </ul>
        <button
          className="btn ghost small"
          onClick={() => {
            const prevBelow = f.increments.length > 1 ? f.increments[f.increments.length - 2].below ?? 0 : 0;
            const add = { below: prevBelow + 10000, step: f.increments[f.increments.length - 1].step };
            setF({ ...f, increments: [...f.increments.slice(0, -1), add, f.increments[f.increments.length - 1]] });
          }}
        >
          + {t('adm.addStep')}
        </button>

        <div className="row center-y">
          <button className="btn primary" disabled={!dirty} onClick={save}>
            {t('common.save')}
          </button>
          {saved && <span className="muted">{t('common.saved')}</span>}
        </div>
      </section>

      <div className="stack">
        <Categories league={league} pin={pin} run={run} />

        <section className="card form">
          <h3>{t('adm.changePin')}</h3>
          <label className="field">
            <span className="label">{t('adm.newPin')}</span>
            <input type="password" minLength={6} value={newPin} onChange={(e) => setNewPin(e.target.value)} autoComplete="new-password" />
          </label>
          <div className="row center-y">
            <button
              className="btn"
              disabled={newPin.length < 6}
              onClick={async () => {
                if (await run(() => rpc('admin_change_pin', { p_pin: pin, p_new_pin: newPin }))) {
                  onPinChange(newPin);
                  setNewPin('');
                  setPinDone(true);
                }
              }}
            >
              {t('adm.changePin')}
            </button>
            {pinDone && <span className="muted">{t('adm.pinChanged')}</span>}
          </div>
        </section>

        <section className="card danger-zone">
          <h3>{t('adm.danger')}</h3>
          <button
            className="btn danger"
            onClick={() => {
              const typed = window.prompt(t('adm.resetPrompt'));
              if (typed === 'RESET') run(() => rpc('admin_reset_auction', { p_pin: pin, p_confirm: typed }));
            }}
          >
            {t('adm.reset')}
          </button>
        </section>
      </div>
    </div>
  );
}

function Categories({ league, pin, run }: AdminProps & { league: League }) {
  const { t } = useT();
  const [rows, setRows] = useState<Category[]>(league.categories);
  const [adding, setAdding] = useState<Category>({ code: '', name: '', name_mr: '', base_price: 1000, sort_order: league.categories.length + 1 });
  useEffect(() => setRows(league.categories), [league.categories]);

  const save = (c: Category) =>
    run(() =>
      rpc('admin_save_category', {
        p_pin: pin,
        p_code: c.code,
        p_name: c.name,
        p_name_mr: c.name_mr,
        p_base_price: c.base_price,
        p_sort_order: c.sort_order,
      }),
    );
  const set = (i: number, patch: Partial<Category>) => setRows(rows.map((r, j) => (j === i ? { ...r, ...patch } : r)));

  return (
    <section className="card">
      <h3>{t('adm.categories')}</h3>
      <table className="cat-table">
        <thead>
          <tr>
            <th>{t('adm.code')}</th>
            <th>{t('adm.catName')}</th>
            <th>{t('adm.catNameMr')}</th>
            <th>{t('auc.basePrice')}</th>
            <th>{t('adm.order')}</th>
            <th />
          </tr>
        </thead>
        <tbody>
          {rows.map((c, i) => {
            const changed = JSON.stringify(c) !== JSON.stringify(league.categories[i]);
            return (
              <tr key={c.code}>
                <td>
                  <b>{c.code}</b>
                </td>
                <td>
                  <input value={c.name} onChange={(e) => set(i, { name: e.target.value })} />
                </td>
                <td>
                  <input value={c.name_mr} onChange={(e) => set(i, { name_mr: e.target.value })} />
                </td>
                <td>
                  <input type="number" min={1} value={c.base_price} onChange={(e) => set(i, { base_price: Number(e.target.value) })} />
                </td>
                <td>
                  <input type="number" value={c.sort_order} onChange={(e) => set(i, { sort_order: Number(e.target.value) })} />
                </td>
                <td className="row">
                  {changed && (
                    <button className="btn primary small" onClick={() => save(c)}>
                      {t('common.save')}
                    </button>
                  )}
                  <button
                    className="btn ghost small"
                    title={t('adm.delete')}
                    onClick={() => run(() => rpc('admin_delete_category', { p_pin: pin, p_code: c.code }), `${t('adm.delete')} ${c.code}?`)}
                  >
                    ✕
                  </button>
                </td>
              </tr>
            );
          })}
          <tr>
            <td>
              <input value={adding.code} maxLength={10} placeholder="D" onChange={(e) => setAdding({ ...adding, code: e.target.value.toUpperCase() })} />
            </td>
            <td>
              <input value={adding.name} onChange={(e) => setAdding({ ...adding, name: e.target.value })} />
            </td>
            <td>
              <input value={adding.name_mr} onChange={(e) => setAdding({ ...adding, name_mr: e.target.value })} />
            </td>
            <td>
              <input type="number" min={1} value={adding.base_price} onChange={(e) => setAdding({ ...adding, base_price: Number(e.target.value) })} />
            </td>
            <td>
              <input type="number" value={adding.sort_order} onChange={(e) => setAdding({ ...adding, sort_order: Number(e.target.value) })} />
            </td>
            <td>
              <button
                className="btn small"
                disabled={!adding.code || !adding.name}
                onClick={async () => {
                  if (await save(adding)) setAdding({ code: '', name: '', name_mr: '', base_price: 1000, sort_order: rows.length + 2 });
                }}
              >
                + {t('adm.addCategory')}
              </button>
            </td>
          </tr>
        </tbody>
      </table>
      <p className="muted small-gap">
        {t('auc.basePrice')}: {league.categories.map((c) => `${c.code} ${money(league, c.base_price)}`).join(' · ')}
      </p>
    </section>
  );
}
