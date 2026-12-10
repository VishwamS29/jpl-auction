import type { ReactNode } from 'react';
import { useT } from './lib/i18n';
import { href } from './lib/nav';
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
      <a href={href('/')} className="brand">
        <BallIcon />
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

const initials = (name: string) =>
  name
    .split(/\s+/)
    .filter(Boolean)
    .map((w) => w[0])
    .slice(0, 2)
    .join('')
    .toUpperCase();

/** Tennis ball (optic yellow felt with the white seam). */
export function BallIcon({ size = 26 }: { size?: number }) {
  return (
    <svg className="ball" width={size} height={size} viewBox="0 0 32 32" aria-hidden>
      <defs>
        <radialGradient id="tbFelt" cx="0.38" cy="0.32" r="0.75">
          <stop offset="0" stopColor="#f4ff8a" />
          <stop offset="0.55" stopColor="#d4ef28" />
          <stop offset="1" stopColor="#9fbf12" />
        </radialGradient>
        <clipPath id="tbClip">
          <circle cx="16" cy="16" r="14" />
        </clipPath>
      </defs>
      <circle cx="16" cy="16" r="14" fill="url(#tbFelt)" />
      <g clipPath="url(#tbClip)" fill="none" stroke="#fff" strokeWidth="2" strokeLinecap="round">
        <path d="M3.5 7.5c6 3 6.5 14 0 17.5" />
        <path d="M28.5 7c-6 3.5-6.5 14.5 0 18" />
      </g>
    </svg>
  );
}

export function Avatar({ player, size = 48 }: { player: Pick<Player, 'name' | 'photo_url'>; size?: number }) {
  return player.photo_url ? (
    <img className="avatar" src={player.photo_url} alt="" style={{ width: size, height: size }} loading="lazy" />
  ) : (
    <span className="avatar initials" style={{ width: size, height: size, fontSize: size * 0.38 }}>
      {initials(player.name)}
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
        <span className="crest" style={{ background: team.color, width: size, height: size, fontSize: size * 0.4 }}>
          {initials(team.name)}
        </span>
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
