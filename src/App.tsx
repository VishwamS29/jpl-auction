import { useEffect, useState } from 'react';
import { isConfigured } from './lib/supabase';
import { Header, SetupNotice } from './components';
import Home from './pages/Home';
import RegisterPlayer from './pages/RegisterPlayer';
import RegisterTeam from './pages/RegisterTeam';
import Live from './pages/Live';
import Admin from './pages/Admin';

// Hash routes work on GitHub Pages without server config:
//   #/  #/live  #/admin  #/register/player  #/register/team
// "#live" and "#admin" (the prototype's links) also work.
function useRoute() {
  const read = () => window.location.hash.replace(/^#\/?/, '').replace(/\/$/, '') || '';
  const [route, setRoute] = useState(read);
  useEffect(() => {
    const on = () => {
      setRoute(read());
      window.scrollTo(0, 0);
    };
    window.addEventListener('hashchange', on);
    return () => window.removeEventListener('hashchange', on);
  }, []);
  return route;
}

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
