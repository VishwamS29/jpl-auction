import { useEffect, useState, type FormEvent, type ReactNode } from 'react';
import { Header, Loading } from '../components';
import { supabase } from '../lib/supabase';
import { useT } from '../lib/i18n';
import { toMarathi } from '../lib/translit';
import { href } from '../lib/nav';
import type { League, Settings } from '../lib/types';

/** Shared shell for both registration forms: loads settings, shows the
 *  closed / done states and handles submit errors. */
export function RegisterShell(props: {
  title: string;
  openKey: 'player_registration_open' | 'team_registration_open';
  onSubmit: () => Promise<void>;
  /** Rules shown above the submit button; the user must tick "I agree". */
  rules: (s: Settings) => string[];
  onReset: () => void;
  children: ReactNode;
}) {
  const { t, err } = useT();
  const [settings, setSettings] = useState<Settings | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [done, setDone] = useState(false);
  const [agreed, setAgreed] = useState(false);

  useEffect(() => {
    supabase
      .from('settings')
      .select('*')
      .eq('id', 1)
      .single()
      .then(({ data }) => setSettings(data as Settings));
  }, []);

  async function submit(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError('');
    try {
      if (!agreed) throw new Error('TERMS_REQUIRED');
      await props.onSubmit();
      setDone(true);
      window.scrollTo(0, 0);
    } catch (ex) {
      setError(err(ex));
    } finally {
      setBusy(false);
    }
  }

  const league = settings ? ({ settings } as League) : null;
  return (
    <>
      <Header league={league} />
      <main className="page narrow">
        <h1>{props.title}</h1>
        {!settings ? (
          <Loading />
        ) : !settings[props.openKey] ? (
          <div className="card">{t('reg.closed')}</div>
        ) : done ? (
          <div className="card success">
            <h2>{t('reg.done')}</h2>
            <p>{t('reg.doneBody')}</p>
            <div className="row">
              <button
                className="btn"
                onClick={() => {
                  props.onReset();
                  setAgreed(false);
                  setDone(false);
                }}
              >
                {t('reg.another')}
              </button>
              <a className="btn ghost" href={href('/live')}>
                {t('nav.live')}
              </a>
            </div>
          </div>
        ) : (
          <form className="card form" onSubmit={submit}>
            {props.children}
            <section className="rules">
              <h3>{t('reg.rulesTitle')}</h3>
              <ol>
                {props.rules(settings).map((r) => (
                  <li key={r}>{r}</li>
                ))}
              </ol>
              <label className="check agree">
                <input type="checkbox" required checked={agreed} onChange={(e) => setAgreed(e.target.checked)} />
                {t('reg.agree')}
              </label>
            </section>
            {error && <p className="error">{error}</p>}
            <button className="btn primary big" disabled={busy}>
              {busy ? t('reg.submitting') : t('reg.submit')}
            </button>
          </form>
        )}
      </main>
    </>
  );
}

export function Field({ label, hint, warn, children }: { label: string; hint?: string; warn?: boolean; children: ReactNode }) {
  return (
    <label className="field">
      <span className="label">{label}</span>
      {children}
      {hint && <span className={`hint ${warn ? 'warn' : ''}`}>{hint}</span>}
    </label>
  );
}

export function PhotoPicker({
  label,
  hint,
  file,
  onChange,
  required = false,
}: {
  label: string;
  hint?: string;
  file: File | null;
  onChange: (f: File | null) => void;
  required?: boolean;
}) {
  const [preview, setPreview] = useState<string | null>(null);
  useEffect(() => {
    if (!file) return setPreview(null);
    const url = URL.createObjectURL(file);
    setPreview(url);
    return () => URL.revokeObjectURL(url);
  }, [file]);
  return (
    <Field label={label} hint={hint} warn={required}>
      <div className="photo-picker">
        {preview ? <img src={preview} alt="" /> : <span className="photo-empty">+</span>}
        <input type="file" accept="image/*" required={required} onChange={(e) => onChange(e.target.files?.[0] ?? null)} />
      </div>
    </Field>
  );
}

/** Shows the automatic Marathi spelling of a name while it is typed. */
export function MarathiPreview({ text }: { text: string }) {
  const { t } = useT();
  const [mr, setMr] = useState('');
  useEffect(() => {
    if (!text.trim()) return setMr('');
    let live = true;
    const timer = window.setTimeout(() => toMarathi(text).then((v) => live && setMr(v)), 400);
    return () => {
      live = false;
      window.clearTimeout(timer);
    };
  }, [text]);
  if (!mr) return null;
  return (
    <span className="hint" lang="mr">
      {t('reg.inMarathi')}: <strong>{mr}</strong>
    </span>
  );
}
