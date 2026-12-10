// Local demo without a Supabase account: runs supabase/schema.sql in an
// in-memory Postgres (PGlite), answers the few Supabase REST calls the app
// makes, and serves the built app. Data is lost when the server stops.
// Usage: npm run demo   → http://localhost:5199
// Live updates arrive by polling (every 15 s, and right after each admin
// action) because this server has no realtime websocket.
import { PGlite } from '@electric-sql/pglite';
import { pgcrypto } from '@electric-sql/pglite/contrib/pgcrypto';
import { createServer } from 'node:http';
import { readFileSync, existsSync } from 'node:fs';
import { extname, join, normalize } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('..', import.meta.url));
const PORT = Number(process.env.PORT || 5199);
const db = new PGlite({ extensions: { pgcrypto } });
await db.exec(`create role anon nologin; create role authenticated nologin;`);
await db.exec(readFileSync(join(root, 'supabase/schema.sql'), 'utf8'));
await seed();
await db.exec(`set role anon`);

const ident = (s) => {
  if (!/^[a-z_][a-z0-9_]*$/.test(s)) throw new Error('bad identifier ' + s);
  return `"${s}"`;
};

async function rest(table, params, single) {
  const vals = [];
  const where = [];
  let order = '';
  let limit = '';
  const cols = (params.get('select') || '*').split(',').map((c) => (c === '*' ? '*' : ident(c))).join(',');
  for (const [k, v] of params) {
    if (k === 'select') continue;
    if (k === 'order') {
      order = ' order by ' + v.split(',').map((o) => {
        const [col, dir = 'asc', nulls] = o.split('.');
        return `${ident(col)} ${dir === 'desc' ? 'desc' : 'asc'}${nulls === 'nullslast' ? ' nulls last' : nulls === 'nullsfirst' ? ' nulls first' : ''}`;
      }).join(',');
    } else if (k === 'limit') {
      limit = ' limit ' + Number(v);
    } else if (v.startsWith('eq.')) {
      vals.push(v.slice(3));
      where.push(`${ident(k)}::text = $${vals.length}`);
    }
  }
  const sql = `select ${cols} from public.${ident(table)}${where.length ? ' where ' + where.join(' and ') : ''}${order}${limit}`;
  const rows = (await db.query(sql, vals)).rows;
  return single ? rows[0] ?? null : rows;
}

async function rpc(fn, args) {
  const names = Object.keys(args);
  const vals = names.map((n) => {
    const v = args[n];
    return v === null || v === undefined ? null : typeof v === 'object' ? JSON.stringify(v) : String(v);
  });
  const sql = `select public.${ident(fn)}(${names.map((n, i) => `${ident(n)} => $${i + 1}`).join(', ')}) as r`;
  return (await db.query(sql, vals)).rows[0].r;
}

const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.png': 'image/png' };

createServer(async (req, res) => {
  const url = new URL(req.url, `http://localhost:${PORT}`);
  const send = (status, body, type = 'application/json') => {
    res.writeHead(status, { 'content-type': type });
    res.end(type === 'application/json' ? JSON.stringify(body) : body);
  };
  try {
    if (url.pathname.startsWith('/rest/v1/rpc/')) {
      let body = '';
      for await (const chunk of req) body += chunk;
      const r = await rpc(url.pathname.split('/').pop(), body ? JSON.parse(body) : {});
      return send(200, r === undefined ? null : r);
    }
    if (url.pathname.startsWith('/rest/v1/')) {
      const single = (req.headers.accept || '').includes('vnd.pgrst.object');
      return send(200, await rest(url.pathname.split('/').pop(), url.searchParams, single));
    }
    if (url.pathname.startsWith('/realtime/') || url.pathname.startsWith('/storage/')) {
      return send(404, { message: 'not available in demo' });
    }
    const file = normalize(join(root, 'dist', url.pathname === '/' ? 'index.html' : url.pathname));
    if (!file.startsWith(join(root, 'dist'))) return send(404, 'not found', 'text/plain');
    // Clean URLs: unknown paths get the app, like GitHub Pages' 404.html.
    if (!existsSync(file) || !extname(file)) return send(200, readFileSync(join(root, 'dist', 'index.html')), 'text/html');
    return send(200, readFileSync(file), types[extname(file)] || 'application/octet-stream');
  } catch (e) {
    return send(400, { message: e.message, code: e.code || 'P0001' });
  }
}).listen(PORT, () => {
  console.log(`Demo running at http://localhost:${PORT}/  (admin PIN: change-me)`);
  console.log(`  Live:  http://localhost:${PORT}/live`);
  console.log(`  Admin: http://localhost:${PORT}/admin`);
});

// Sample league: 6 teams, 64 approved players, 4 pending.
async function seed() {
  const PIN = 'change-me';
  const call = (sql, params) => db.query(sql, params);
  await call(`select admin_update_settings($1, $2)`, [PIN, JSON.stringify({
    league_name: 'JPL 2027', league_name_mr: 'जेपीएल 2027', team_purse: 100000, base_price: 1000, min_squad: 10, max_squad: 12,
    player_registration_open: true, team_registration_open: true,
  })]);
  const teams = [
    ['Jai Malhar Warriors', 'जय मल्हार वॉरियर्स', '#dc2626'],
    ['Sahyadri Strikers', 'सह्याद्री स्ट्रायकर्स', '#2563eb'],
    ['Krishna Kings', 'कृष्णा किंग्स', '#7c3aed'],
    ['Shivneri Sixers', 'शिवनेरी सिक्सर्स', '#ea580c'],
    ['Panchganga Panthers', 'पंचगंगा पँथर्स', '#0d9488'],
    ['Deccan Chargers', 'दख्खन चार्जर्स', '#ca8a04'],
  ];
  for (const [i, [name, name_mr, color]] of teams.entries()) {
    const { rows } = await call(`select register_team($1) id`, [JSON.stringify({
      name, name_mr, color, owner_name: `Owner ${i + 1}`, phone: `90000000${10 + i}`, agreed: true,
    })]);
    await call(`select admin_update_team($1,$2,'{"status":"approved"}')`, [PIN, rows[0].id]);
  }
  const first = ['Rohan', 'Sachin', 'Amol', 'Vishal', 'Sagar', 'Nikhil', 'Ganesh', 'Prashant', 'Akash', 'Omkar', 'Tushar', 'Swapnil', 'Mahesh', 'Rahul', 'Sanket', 'Pratik', 'Kunal', 'Yogesh', 'Ajay', 'Suraj'];
  const firstMr = ['रोहन', 'सचिन', 'अमोल', 'विशाल', 'सागर', 'निखिल', 'गणेश', 'प्रशांत', 'आकाश', 'ओंकार', 'तुषार', 'स्वप्नील', 'महेश', 'राहुल', 'संकेत', 'प्रतीक', 'कुणाल', 'योगेश', 'अजय', 'सूरज'];
  const last = ['Patil', 'Jadhav', 'Pawar', 'Shinde'];
  const lastMr = ['पाटील', 'जाधव', 'पवार', 'शिंदे'];
  const roles = ['batter', 'bowler', 'all_rounder', 'batter', 'all_rounder', 'bowler'];
  const bowl = ['none', 'right_fast', 'right_spin', 'left_spin', 'right_fast', 'left_fast'];
  for (let i = 0; i < 68; i++) {
    const role = roles[i % roles.length];
    const { rows } = await call(`select register_player($1) id`, [JSON.stringify({
      name: `${first[i % 20]} ${last[(i + Math.floor(i / 20)) % 4]}`,
      name_mr: `${firstMr[i % 20]} ${lastMr[(i + Math.floor(i / 20)) % 4]}`,
      role,
      batting_style: i % 5 === 0 ? 'left' : 'right',
      bowling_style: bowl[i % bowl.length],
      area: ['Karad', 'Satara', 'Wai', 'Koregaon'][i % 4],
      phone: `98${String(10000000 + i).padStart(8, '0')}`,
      photo_url: 'https://example.test/demo.jpg', // photos are compulsory; cleared below
      agreed: true,
    })]);
    if (i < 64) await call(`select admin_update_player($1,$2,'{"status":"approved"}')`, [PIN, rows[0].id]);
  }
  await call(`update public.players set photo_url = null`);
}
