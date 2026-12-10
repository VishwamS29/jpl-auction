import { useEffect, useState, type FormEvent, type ReactNode } from 'react';
import { Header } from '../components';
import { supabase } from '../lib/supabase';
import { useT } from '../lib/i18n';
import type { League, Settings } from '../lib/types';

/** Shared shell for both registration forms: loads settings, shows the
 *  closed / done states and handles submit errors. */
export function RegisterShell(props: {
  title: string;
  openKey: 'player_registration_open' | 'team_registration_open';
  onSubmit: () => Promise<void>;
  onReset: () => void;
  children: ReactNode;
}) {
  const { t, err } = useT();
  const [settings, setSettings] = useState<Settings | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [done, setDone] = useState(false);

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
        {settings && !settings[props.openKey] ? (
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
                  setDone(false);
                }}
              >
                {t('reg.another')}
              </button>
              <a className="btn ghost" href="#/live">
                {t('nav.live')}
              </a>
            </div>
          </div>
        ) : (
          <form className="card form" onSubmit={submit}>
            {props.children}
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

export function Field({ label, hint, children }: { label: string; hint?: string; children: ReactNode }) {
  return (
    <label className="field">
      <span className="label">{label}</span>
      {children}
      {hint && <span className="hint">{hint}</span>}
    </label>
  );
}

export function PhotoPicker({
  label,
  hint,
  file,
  onChange,
}: {
  label: string;
  hint?: string;
  file: File | null;
  onChange: (f: File | null) => void;
}) {
  const [preview, setPreview] = useState<string | null>(null);
  useEffect(() => {
    if (!file) return setPreview(null);
    const url = URL.createObjectURL(file);
    setPreview(url);
    return () => URL.revokeObjectURL(url);
  }, [file]);
  return (
    <Field label={label} hint={hint}>
      <div className="photo-picker">
        {preview ? <img src={preview} alt="" /> : <span className="photo-empty">+</span>}
        <input type="file" accept="image/*" onChange={(e) => onChange(e.target.files?.[0] ?? null)} />
      </div>
    </Field>
  );
}
