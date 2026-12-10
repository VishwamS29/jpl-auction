import { useState } from 'react';
import { rpc } from '../lib/supabase';
import { uploadPhoto } from '../lib/photo';
import { useT } from '../lib/i18n';
import { ROLES, type Role } from '../lib/types';
import { toMarathi } from '../lib/translit';
import { Field, MarathiPreview, PhotoPicker, RegisterShell } from './RegisterForm';

const empty = { name: '', phone: '', role: '' as Role | '', batting_style: 'right', area: '' };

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
      rules={() => [1, 2, 3, 4, 5, 6].map((n) => t(`rules.player.${n}` as 'rules.player.1'))}
      onSubmit={async () => {
        if (!photo) throw new Error('PHOTO_REQUIRED');
        const [photo_url, name_mr] = await Promise.all([photo ? uploadPhoto(photo, 'players') : null, toMarathi(f.name)]);
        await rpc('register_player', { p: { ...f, name_mr, photo_url, agreed: true } });
      }}
    >
      <Field label={t('reg.name')}>
        <input required maxLength={80} value={f.name} onChange={set('name')} autoComplete="name" />
        <MarathiPreview text={f.name} />
      </Field>
      <Field label={t('reg.phone')} hint={t('reg.phoneHint')}>
        <input required type="tel" inputMode="numeric" maxLength={16} value={f.phone} onChange={set('phone')} autoComplete="tel" />
      </Field>
      <Field label={t('reg.role')}>
        <div className="choice-grid three">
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
      <Field label={`${t('reg.area')} (${t('common.optional')})`}>
        <input maxLength={80} value={f.area} onChange={set('area')} />
      </Field>
      <PhotoPicker label={`${t('reg.photo')} (${t('reg.photoRequired')})`} hint={t('reg.photoHint')} file={photo} onChange={setPhoto} required />
    </RegisterShell>
  );
}
