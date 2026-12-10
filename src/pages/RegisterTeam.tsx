import { useState } from 'react';
import { rpc } from '../lib/supabase';
import { uploadPhoto } from '../lib/photo';
import { useT } from '../lib/i18n';
import { Field, PhotoPicker, RegisterShell } from './RegisterForm';

const empty = { name: '', name_mr: '', owner_name: '', phone: '', color: '#1f6feb' };

export default function RegisterTeam() {
  const { t } = useT();
  const [f, setF] = useState(empty);
  const [logo, setLogo] = useState<File | null>(null);
  const set = (k: keyof typeof empty) => (e: { target: { value: string } }) => setF({ ...f, [k]: e.target.value });

  return (
    <RegisterShell
      title={t('reg.teamTitle')}
      openKey="team_registration_open"
      onReset={() => {
        setF(empty);
        setLogo(null);
      }}
      onSubmit={async () => {
        const logo_url = logo ? await uploadPhoto(logo, 'teams', 400) : null;
        await rpc('register_team', { p: { ...f, logo_url } });
      }}
    >
      <Field label={t('reg.teamName')}>
        <input required maxLength={60} value={f.name} onChange={set('name')} />
      </Field>
      <Field label={t('reg.teamNameMr')}>
        <input required maxLength={60} value={f.name_mr} onChange={set('name_mr')} lang="mr" />
      </Field>
      <Field label={t('reg.owner')}>
        <input required maxLength={80} value={f.owner_name} onChange={set('owner_name')} autoComplete="name" />
      </Field>
      <Field label={t('reg.phone')} hint={t('reg.phoneHint')}>
        <input required type="tel" inputMode="numeric" maxLength={16} value={f.phone} onChange={set('phone')} autoComplete="tel" />
      </Field>
      <Field label={t('reg.color')}>
        <input type="color" value={f.color} onChange={set('color')} className="color" />
      </Field>
      <PhotoPicker label={`${t('reg.logo')} (${t('common.optional')})`} file={logo} onChange={setLogo} />
    </RegisterShell>
  );
}
