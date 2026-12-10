import { useState, type FormEvent } from 'react';
import { Header, LiveDot, Loading } from '../components';
import { useLeague } from '../lib/data';
import { useT } from '../lib/i18n';
import { rpc } from '../lib/supabase';
import AdminAuction from './AdminAuction';
import AdminRegistrations from './AdminRegistrations';
import AdminSettings from './AdminSettings';

type Tab = 'auction' | 'registrations' | 'settings';
const PIN_KEY = 'jpl-admin-pin';

export type AdminProps = {
  pin: string;
  /** Runs an admin action; shows the translated error and locks the
   *  screen if the PIN stopped working (e.g. changed on another device). */
  run: (fn: () => Promise<unknown>, confirmText?: string) => Promise<boolean>;
};

export default function Admin() {
  const { t, err } = useT();
  const { league, online, reload } = useLeague();
  const [pin, setPin] = useState<string | null>(() => sessionStorage.getItem(PIN_KEY));
  const [tab, setTab] = useState<Tab>('auction');
  const [toast, setToast] = useState('');
  const [busy, setBusy] = useState(false);

  const lock = () => {
    sessionStorage.removeItem(PIN_KEY);
    setPin(null);
  };

  const run: AdminProps['run'] = async (fn, confirmText) => {
    if (confirmText && !window.confirm(confirmText)) return false;
    setBusy(true);
    try {
      await fn();
      setToast('');
      await reload();
      return true;
    } catch (e) {
      const msg = (e as Error).message;
      if (msg.includes('INVALID_PIN')) lock();
      setToast(err(e));
      window.setTimeout(() => setToast(''), 4000);
      return false;
    } finally {
      setBusy(false);
    }
  };

  if (!pin) return <Login league={league} onLogin={setPin} />;
  if (!league) return <><Header league={null} /><Loading /></>;

  return (
    <>
      <Header
        league={league}
        sub={<span className="tag">{t('adm.title')}</span>}
        right={
          <>
            <LiveDot online={online} />
            <button className="btn ghost small" onClick={lock}>
              {t('adm.logout')}
            </button>
          </>
        }
      />
      <main className={`page admin ${busy ? 'busy' : ''}`}>
        {pin === 'change-me' && <p className="banner warn">{t('adm.defaultPinWarning')}</p>}
        <div className="tabs" role="tablist">
          {(['auction', 'registrations', 'settings'] as Tab[]).map((k) => (
            <button key={k} role="tab" aria-selected={tab === k} className={tab === k ? 'on' : ''} onClick={() => setTab(k)}>
              {k === 'auction' ? t('adm.tabAuction') : k === 'registrations' ? t('adm.tabRegistrations') : t('adm.tabSettings')}
            </button>
          ))}
        </div>
        {tab === 'auction' && <AdminAuction league={league} pin={pin} run={run} />}
        {tab === 'registrations' && <AdminRegistrations league={league} pin={pin} run={run} />}
        {tab === 'settings' && <AdminSettings league={league} pin={pin} run={run} onPinChange={(p) => {
          sessionStorage.setItem(PIN_KEY, p);
          setPin(p);
        }} />}
      </main>
      {toast && (
        <div className="toast" role="alert" onClick={() => setToast('')}>
          {toast}
        </div>
      )}
    </>
  );
}

function Login({ league, onLogin }: { league: ReturnType<typeof useLeague>['league']; onLogin: (pin: string) => void }) {
  const { t, err } = useT();
  const [value, setValue] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  async function submit(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError('');
    try {
      const ok = await rpc<boolean>('admin_login', { p_pin: value });
      if (!ok) throw new Error('INVALID_PIN');
      sessionStorage.setItem(PIN_KEY, value);
      onLogin(value);
    } catch (ex) {
      setError(err(ex));
    } finally {
      setBusy(false);
    }
  }
  return (
    <>
      <Header league={league} />
      <main className="page narrow">
        <form className="card form login" onSubmit={submit}>
          <h1>{t('adm.title')}</h1>
          <label className="field">
            <span className="label">{t('adm.pin')}</span>
            <input type="password" autoFocus required value={value} onChange={(e) => setValue(e.target.value)} autoComplete="current-password" />
          </label>
          {error && <p className="error">{error}</p>}
          <button className="btn primary big" disabled={busy}>
            {t('adm.login')}
          </button>
        </form>
      </main>
    </>
  );
}
