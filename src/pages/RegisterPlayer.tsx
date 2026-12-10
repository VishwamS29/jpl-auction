import { useState } from 'react';
import { rpc } from '../lib/supabase';
import { uploadPhoto } from '../lib/photo';
import { useT } from '../lib/i18n';
import { BOWLING_STYLES, ROLES, type Role } from '../lib/types';
import { Field, PhotoPicker, RegisterShell } from './RegisterForm';

const empty = { name: '', name_mr: '', phone: '', role: '' as Role | '', batting_style: 'right', bowling_style: 'none', area: '' };

export default function RegisterPlayer() {
  const { t } = useT();
  const [f, setF] = useState(empty);
  const [photo, setPhoto] = useState<File | null>(null);
  const set = (k: keyof typeof empty) => (e: { target: { value: string } }) => setF({ ...f, [k]: e.target.value });

  return (
    <RegisterShell
      title={t('reg.playerTitle')}
      openKey="player_registration_open"
      onReset={() => {
        setF(empty);
        setPhoto(null);
      }}
      onSubmit={async () => {
        const photo_url = photo ? await uploadPhoto(photo, 'players') : null;
        await rpc('register_player', { p: { ...f, photo_url } });
      }}
    >
      <Field label={t('reg.name')}>
        <input required maxLength={80} value={f.name} onChange={set('name')} autoComplete="name" />
      </Field>
      <Field label={t('reg.nameMr')}>
        <input required maxLength={80} value={f.name_mr} onChange={set('name_mr')} lang="mr" />
      </Field>
      <Field label={t('reg.phone')} hint={t('reg.phoneHint')}>
        <input required type="tel" inputMode="numeric" maxLength={16} value={f.phone} onChange={set('phone')} autoComplete="tel" />
      </Field>
      <Field label={t('reg.role')}>
        <div className="choice-grid">
          {ROLES.map((r) => (
            <label key={r} className={`choice ${f.role === r ? 'on' : ''}`}>
              <input type="radio" name="role" required value={r} checked={f.role === r} onChange={set('role')} />
              {t(`role.${r}`)}
            </label>
          ))}
        </div>
      </Field>
      <Field label={t('reg.batting')}>
        <div className="choice-grid two">
          {(['right', 'left'] as const).map((b) => (
            <label key={b} className={`choice ${f.batting_style === b ? 'on' : ''}`}>
              <input type="radio" name="bat" value={b} checked={f.batting_style === b} onChange={set('batting_style')} />
              {t(`bat.${b}`)}
            </label>
          ))}
        </div>
      </Field>
      <Field label={t('reg.bowling')}>
        <select value={f.bowling_style} onChange={set('bowling_style')}>
          {BOWLING_STYLES.map((b) => (
            <option key={b} value={b}>
              {t(`bowl.${b}`)}
            </option>
          ))}
        </select>
      </Field>
      <Field label={`${t('reg.area')} (${t('common.optional')})`}>
        <input maxLength={80} value={f.area} onChange={set('area')} />
      </Field>
      <PhotoPicker label={t('reg.photo')} hint={t('reg.photoHint')} file={photo} onChange={setPhoto} />
    </RegisterShell>
  );
}
