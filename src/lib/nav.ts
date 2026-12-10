// Clean URLs: /live, /admin, /register/player, /register/team.
// The site may live under a sub-path (GitHub Pages: /jpl-auction/), which
// Vite passes in as import.meta.env.BASE_URL.

import { useEffect, useState } from 'react';

const BASE = import.meta.env.BASE_URL.replace(/\/$/, ''); // '' or '/jpl-auction'

export const ROUTES = ['live', 'admin', 'register/player', 'register/team'] as const;

/** Link address for an app path such as '/live'. */
export const href = (path: string) => BASE + (path.startsWith('/') ? path : '/' + path);

/** Full address for sharing, e.g. https://…/jpl-auction/live */
export const fullUrl = (path: string) => window.location.origin + href(path);

export function navigate(path: string) {
  window.history.pushState(null, '', href(path));
  window.dispatchEvent(new PopStateEvent('popstate'));
}

function readRoute(): string {
  let p = window.location.pathname;
  if (BASE && p.startsWith(BASE)) p = p.slice(BASE.length);
  return p.replace(/^\/+|\/+$/g, '').replace(/\/index\.html$/, '').replace(/^index\.html$/, '');
}

// Old links such as …/#/live or …/#admin move to the clean address.
function upgradeHashLink() {
  const h = window.location.hash.replace(/^#\/?/, '').replace(/\/$/, '');
  if (h && (ROUTES as readonly string[]).includes(h)) {
    window.history.replaceState(null, '', href('/' + h));
  } else if (window.location.hash === '#/' || window.location.hash === '#') {
    window.history.replaceState(null, '', href('/'));
  }
}

export function useRoute(): string {
  const [route, setRoute] = useState(() => {
    upgradeHashLink();
    return readRoute();
  });
  useEffect(() => {
    const on = () => {
      setRoute(readRoute());
      window.scrollTo(0, 0);
    };
    // Same-site links change the page without a reload.
    const click = (e: MouseEvent) => {
      if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
      const a = (e.target as Element).closest?.('a');
      if (!a || a.target || a.hasAttribute('download')) return;
      const url = new URL(a.href, window.location.href);
      if (url.origin !== window.location.origin || !url.pathname.startsWith(BASE + '/') && url.pathname !== BASE) return;
      e.preventDefault();
      window.history.pushState(null, '', url.pathname + url.search);
      on();
    };
    const onHash = () => {
      upgradeHashLink();
      on();
    };
    window.addEventListener('popstate', on);
    window.addEventListener('hashchange', onHash);
    document.addEventListener('click', click);
    return () => {
      window.removeEventListener('popstate', on);
      window.removeEventListener('hashchange', onHash);
      document.removeEventListener('click', click);
    };
  }, []);
  return route;
}
