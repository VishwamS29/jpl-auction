import { useState } from 'react';
import { Header, LiveDot, Loading } from '../components';
import { BidHistory, PlayerList, Stage, TeamsBoard } from '../auction';
import { useLeague } from '../lib/data';
import { useT } from '../lib/i18n';

type Tab = 'teams' | 'sold' | 'remaining';

/** Read-only view for owners, players and anyone watching. No controls. */
export default function Live() {
  const { league, online } = useLeague();
  const { t } = useT();
  const [tab, setTab] = useState<Tab>('teams');
  if (!league) return <><Header league={null} /><Loading /></>;

  const approved = league.players.filter((p) => p.status === 'approved');
  const sold = league.log
    .filter((l) => l.event === 'sold')
    .map((l) => approved.find((p) => p.id === l.player_id && p.auction_status === 'sold'))
    .filter((p, i, arr) => p && arr.indexOf(p) === i) as typeof approved;
  const remaining = approved.filter((p) => p.auction_status !== 'sold' && p.id !== league.state.current_player_id);

  return (
    <>
      <Header league={league} sub={<span className="tag muted">{t('common.readOnly')}</span>} right={<LiveDot online={online} />} />
      <main className="page live">
        <Stage league={league} big />
        <BidHistory league={league} />
        <div className="tabs" role="tablist">
          {(['teams', 'sold', 'remaining'] as Tab[]).map((k) => (
            <button key={k} role="tab" aria-selected={tab === k} className={tab === k ? 'on' : ''} onClick={() => setTab(k)}>
              {k === 'teams' ? t('auc.teams') : k === 'sold' ? `${t('auc.soldList')} (${sold.length})` : `${t('auc.remaining')} (${remaining.length})`}
            </button>
          ))}
        </div>
        {tab === 'teams' && <TeamsBoard league={league} />}
        {tab === 'sold' && <PlayerList league={league} players={sold} showTeam />}
        {tab === 'remaining' && <PlayerList league={league} players={remaining} />}
      </main>
    </>
  );
}
