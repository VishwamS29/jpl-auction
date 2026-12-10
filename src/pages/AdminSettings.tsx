import { useEffect, useState } from 'react';
import { money } from '../components';
import { useT } from '../lib/i18n';
import { rpc } from '../lib/supabase';
import { toMarathi } from '../lib/translit';
import type { Increment, League } from '../lib/types';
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

  const num = (k: 'team_purse' | 'base_price' | 'min_squad' | 'max_squad') => (e: { target: { value: string } }) =>
    setF({ ...f, [k]: Number(e.target.value) });
  const setInc = (i: number, patch: Partial<Increment>) =>
    setF({ ...f, increments: f.increments.map((x, j) => (j === i ? { ...x, ...patch } : x)) });

  async function save() {
    // The Marathi league name follows the English one automatically.
    const league_name_mr = f.league_name !== s.league_name ? (await toMarathi(f.league_name)) || f.league_name_mr : f.league_name_mr;
    const ok = await run(() => rpc('admin_update_settings', { p_pin: pin, p: { ...f, league_name_mr } }));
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
        <div className="row wrap">
          <label className="field">
            <span className="label">{t('adm.currency')}</span>
            <input value={f.currency_label} onChange={(e) => setF({ ...f, currency_label: e.target.value })} />
          </label>
          <label className="field">
            <span className="label">{t('adm.teamPurse')}</span>
            <input type="number" min={1} value={f.team_purse} onChange={num('team_purse')} />
          </label>
          <label className="field">
            <span className="label">{t('auc.basePrice')}</span>
            <input type="number" min={1} value={f.base_price} onChange={num('base_price')} />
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
        <p className="hint">
          {t('adm.maxBidRule', {
            max: money(league, f.team_purse - f.base_price * Math.max(f.min_squad - 1, 0)),
            n: Math.max(f.min_squad - 1, 0),
            base: money(league, f.base_price),
          })}
        </p>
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
