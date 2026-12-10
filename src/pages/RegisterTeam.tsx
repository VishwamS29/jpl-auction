import { useState } from 'react';
import { rpc } from '../lib/supabase';
import { uploadPhoto } from '../lib/photo';
import { useT } from '../lib/i18n';
import { toMarathi } from '../lib/translit';
import { Field, MarathiPreview, PhotoPicker, RegisterShell } from './RegisterForm';

const empty = { name: '', owner_name: '', phone: '' };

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
      rules={() => [1, 2, 3, 4, 5].map((n) => t(`rules.team.${n}` as 'rules.team.1'))}
      onSubmit={async () => {
        const [logo_url, name_mr] = await Promise.all([logo ? uploadPhoto(logo, 'teams', 400) : null, toMarathi(f.name)]);
        await rpc('register_team', { p: { ...f, name_mr, logo_url, agreed: true } });
      }}
    >
      <Field label={t('reg.teamName')}>
        <input required maxLength={60} value={f.name} onChange={set('name')} />
        <MarathiPreview text={f.name} />
      </Field>
      <Field label={t('reg.owner')}>
        <input required maxLength={80} value={f.owner_name} onChange={set('owner_name')} autoComplete="name" />
      </Field>
      <Field label={t('reg.phone')} hint={t('reg.phoneHint')}>
        <input required type="tel" inputMode="numeric" maxLength={16} value={f.phone} onChange={set('phone')} autoComplete="tel" />
      </Field>
      <PhotoPicker label={`${t('reg.logo')} (${t('common.optional')})`} file={logo} onChange={setLogo} />
    </RegisterShell>
  );
}
