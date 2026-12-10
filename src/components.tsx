import type { ReactNode } from 'react';
import { useT } from './lib/i18n';
import type { League, Player, Team } from './lib/types';

export function money(league: League | null, n: number | null | undefined): string {
  if (n == null) return '—';
  const label = league?.settings.currency_label ?? '';
  const num = n.toLocaleString('en-IN');
  return label === '₹' ? `₹${num}` : `${num} ${label}`.trim();
}

export function LangToggle() {
  const { lang, setLang, t } = useT();
  return (
    <button className="btn ghost small lang" onClick={() => setLang(lang === 'en' ? 'mr' : 'en')}>
      {t('lang.switch')}
    </button>
  );
}

export function Header({ league, right, sub }: { league: League | null; right?: ReactNode; sub?: ReactNode }) {
  const { lang } = useT();
  const title = league ? (lang === 'mr' && league.settings.league_name_mr) || league.settings.league_name : '';
  return (
    <header className="topbar">
      <a href="#/" className="brand">
        <span className="ball" aria-hidden>●</span>
        <span>{title}</span>
        {sub && <span className="brand-sub">{sub}</span>}
      </a>
      <div className="topbar-right">
        {right}
        <LangToggle />
      </div>
    </header>
  );
}

export function Avatar({ player, size = 48 }: { player: Pick<Player, 'name' | 'photo_url'>; size?: number }) {
  const initials = player.name
    .split(/\s+/)
    .map((w) => w[0])
    .slice(0, 2)
    .join('')
    .toUpperCase();
  return player.photo_url ? (
    <img className="avatar" src={player.photo_url} alt="" style={{ width: size, height: size }} loading="lazy" />
  ) : (
    <span className="avatar initials" style={{ width: size, height: size, fontSize: size * 0.38 }}>
      {initials}
    </span>
  );
}

export function TeamBadge({ team, size = 28 }: { team: Team; size?: number }) {
  const { nm } = useT();
  return (
    <span className="team-badge">
      {team.logo_url ? (
        <img src={team.logo_url} alt="" style={{ width: size, height: size }} />
      ) : (
        <span className="dot" style={{ background: team.color, width: size * 0.5, height: size * 0.5 }} />
      )}
      <span>{nm(team)}</span>
    </span>
  );
}

export function LiveDot({ online }: { online: boolean }) {
  const { t } = useT();
  return (
    <span className={`live-dot ${online ? 'on' : 'off'}`}>
      <span className="pulse" />
      {online ? t('common.live') : t('common.reconnecting')}
    </span>
  );
}

export function Loading() {
  const { t } = useT();
  return <div className="center muted pad">{t('common.loading')}</div>;
}

export function SetupNotice() {
  const { t } = useT();
  return (
    <div className="card setup">
      <h2>{t('setup.title')}</h2>
      <p>{t('setup.body')}</p>
    </div>
  );
}

export function PlayerMeta({ player }: { player: Player }) {
  const { t } = useT();
  const parts = [t(`role.${player.role}` as 'role.batter')];
  if (player.batting_style) parts.push(t(`bat.${player.batting_style}` as 'bat.right'));
  if (player.bowling_style && player.bowling_style !== 'none') parts.push(t(`bowl.${player.bowling_style}` as 'bowl.none'));
  return <span className="muted">{parts.join(' · ')}</span>;
}
