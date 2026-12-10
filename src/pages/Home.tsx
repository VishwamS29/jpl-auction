import { Header } from '../components';
import { useLeague } from '../lib/data';
import { useT } from '../lib/i18n';

export default function Home() {
  const { league } = useLeague();
  const { t, lang } = useT();
  const s = league?.settings;
  return (
    <>
      <Header league={league} />
      <main className="page narrow">
        <section className="hero">
          <p className="eyebrow">{t('home.tagline')}</p>
          <h1>{s ? (lang === 'mr' && s.league_name_mr) || s.league_name : ' '}</h1>
        </section>
        <nav className="home-cards">
          <a className="card link-card accent" href="#/live">
            <strong>{t('home.live')}</strong>
            <span className="muted">{t('home.liveHint')}</span>
          </a>
          {s?.player_registration_open !== false && (
            <a className="card link-card" href="#/register/player">
              <strong>{t('home.registerPlayer')}</strong>
              <span className="muted">{t('home.registerPlayerHint')}</span>
            </a>
          )}
          {s?.team_registration_open !== false && (
            <a className="card link-card" href="#/register/team">
              <strong>{t('home.registerTeam')}</strong>
              <span className="muted">{t('home.registerTeamHint')}</span>
            </a>
          )}
        </nav>
      </main>
    </>
  );
}

