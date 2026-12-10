import { defineConfig, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';
import { copyFileSync, mkdirSync } from 'node:fs';
import { join } from 'node:path';

// Clean URLs on a static host (GitHub Pages has no rewrites): give every
// route its own copy of index.html, and use it as 404.html for anything else.
const ROUTES = ['live', 'admin', 'register/player', 'register/team'];
function routeCopies(): Plugin {
  let outDir = 'dist';
  return {
    name: 'route-copies',
    apply: 'build',
    configResolved(c) {
      outDir = c.build.outDir;
    },
    closeBundle() {
      const index = join(outDir, 'index.html');
      for (const r of ROUTES) {
        mkdirSync(join(outDir, r), { recursive: true });
        copyFileSync(index, join(outDir, r, 'index.html'));
      }
      copyFileSync(index, join(outDir, '404.html'));
    },
  };
}

// BASE_PATH is the folder the site is served from, e.g. /jpl-auction/ on
// https://<user>.github.io/jpl-auction/ (set in the deploy workflow).
export default defineConfig({
  plugins: [react(), routeCopies()],
  base: process.env.BASE_PATH || '/',
});
