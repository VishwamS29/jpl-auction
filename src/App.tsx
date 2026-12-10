import { isConfigured } from './lib/supabase';
import { useRoute } from './lib/nav';
import { Header, SetupNotice } from './components';
import Home from './pages/Home';
import RegisterPlayer from './pages/RegisterPlayer';
import RegisterTeam from './pages/RegisterTeam';
import Live from './pages/Live';
import Admin from './pages/Admin';

export default function App() {
  const route = useRoute();
  if (!isConfigured) {
    return (
      <>
        <Header league={null} />
        <main className="page narrow">
          <SetupNotice />
        </main>
      </>
    );
  }
  switch (route) {
    case 'live':
      return <Live />;
    case 'admin':
      return <Admin />;
    case 'register/player':
      return <RegisterPlayer />;
    case 'register/team':
      return <RegisterTeam />;
    default:
      return <Home />;
  }
}
