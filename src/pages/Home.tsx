import type { ReactNode } from 'react';
import { href } from '../lib/nav';
import { BallIcon, Header } from '../components';
import { useLeague } from '../lib/data';
import { useT } from '../lib/i18n';

export default function Home() {
  const { league } = useLeague();
  const { t, lang } = useT();
  const s = league?.settings;
  const leagueName = s ? (lang === 'mr' && s.league_name_mr) || s.league_name : '';
  const teams = league?.teams.filter((tm) => tm.status === 'approved').length;
  const players = league?.players.filter((p) => p.status === 'approved').length;
  const sold = league?.players.filter((p) => p.auction_status === 'sold').length;
  return (
    <>
      <Header league={league} />
      <section className="hero">
        <div className="hero-inner">
          <BallIcon size={56} />
          <p className="eyebrow">{leagueName ? t('home.tagline', { league: leagueName }) : ' '}</p>
          <h1>{leagueName || ' '}</h1>
          <p className="hero-sub">{t('home.subtitle')}</p>
          {league && (
            <div className="hero-stats">
              <Stat n={teams} label={t('auc.teams')} />
              <Stat n={players} label={t('home.players')} />
              <Stat n={sold} label={t('auc.soldList')} />
            </div>
          )}
        </div>
      </section>
      <main className="page narrow home">
        <nav className="home-cards">
          <HomeCard to="/live" accent icon={<IconLive />} title={t('home.live')} hint={t('home.liveHint')} />
          {s?.player_registration_open && (
            <HomeCard to="/register/player" icon={<IconPlayer />} title={t('home.registerPlayer')} hint={t('home.registerPlayerHint')} />
          )}
          {s?.team_registration_open && (
            <HomeCard to="/register/team" icon={<IconTeam />} title={t('home.registerTeam')} hint={t('home.registerTeamHint')} />
          )}
        </nav>
      </main>
    </>
  );
}

function Stat({ n, label }: { n?: number; label: string }) {
  return (
    <span className="hero-stat">
      <b>{n ?? '–'}</b>
      <small>{label}</small>
    </span>
  );
}

function HomeCard(props: { to: string; title: string; hint: string; icon: ReactNode; accent?: boolean }) {
  return (
    <a className={`card link-card ${props.accent ? 'accent' : ''}`} href={href(props.to)}>
      <span className="link-icon">{props.icon}</span>
      <span className="grow">
        <strong>{props.title}</strong>
        <span className="muted">{props.hint}</span>
      </span>
      <span className="chev" aria-hidden>
        ›
      </span>
    </a>
  );
}

const svg = { width: 24, height: 24, viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor', strokeWidth: 2, strokeLinecap: 'round', strokeLinejoin: 'round' } as const;
const IconLive = () => (
  <svg {...svg}>
    <circle cx="12" cy="12" r="2.5" />
    <path d="M7.8 7.8a6 6 0 0 0 0 8.4M16.2 7.8a6 6 0 0 1 0 8.4M5 5a10 10 0 0 0 0 14M19 5a10 10 0 0 1 0 14" />
  </svg>
);
const IconPlayer = () => (
  <svg {...svg}>
    <circle cx="12" cy="7" r="4" />
    <path d="M4 21v-1a7 7 0 0 1 14 0v1" />
  </svg>
);
const IconTeam = () => (
  <svg {...svg}>
    <path d="M12 3l8 3v6c0 5-3.5 8-8 9-4.5-1-8-4-8-9V6z" />
    <path d="M9 12l2 2 4-4" />
  </svg>
);
