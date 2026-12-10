// Runs supabase/schema.sql in an in-memory Postgres (PGlite) and walks
// through registration and a full auction, as the website (anon) would.
// Usage: npm run test:sql
import { PGlite } from '@electric-sql/pglite';
import { pgcrypto } from '@electric-sql/pglite/contrib/pgcrypto';
import { readFileSync } from 'node:fs';
import assert from 'node:assert/strict';

const db = new PGlite({ extensions: { pgcrypto } });
await db.exec(`create role anon nologin; create role authenticated nologin;`);
await db.exec(readFileSync(new URL('../supabase/schema.sql', import.meta.url), 'utf8'));
await db.exec(`set role anon`);

const PIN = 'change-me';
let passed = 0;
const one = async (sql, params = []) => (await db.query(sql, params)).rows[0];
const all = async (sql, params = []) => (await db.query(sql, params)).rows;
async function fails(sql, params, code) {
  try {
    await db.query(sql, params);
  } catch (e) {
    assert.match(e.message, new RegExp(code), `expected ${code}, got ${e.message}`);
    return;
  }
  assert.fail(`expected ${code}, but the query succeeded: ${sql}`);
}
async function test(name, fn) {
  await fn();
  passed++;
  console.log('  ok -', name);
}

await test('admin login checks the PIN', async () => {
  assert.equal((await one(`select admin_login($1) ok`, [PIN])).ok, true);
  assert.equal((await one(`select admin_login('wrong') ok`)).ok, false);
  await fails(`select admin_shuffle_lots('wrong')`, [], 'INVALID_PIN');
});

await test('anon cannot write tables or read contacts / PIN hash', async () => {
  await fails(`insert into teams (name, owner_name) values ('x','y')`, [], 'permission denied');
  await fails(`update settings set team_purse = 1`, [], 'permission denied');
  await fails(`select * from player_contacts`, [], 'permission denied');
  await fails(`select * from admin_secret`, [], 'permission denied');
  await fails(`select private.bid_block_reason(null, 1)`, [], 'permission denied');
});

// League: purse 10000, squad 2-3, base prices A=2000 B=1000 C=500.
await db.query(`select admin_update_settings($1, $2)`, [PIN, JSON.stringify({
  team_purse: 10000, min_squad: 2, max_squad: 3,
  increments: [{ below: 3000, step: 500 }, { below: null, step: 1000 }],
})]);
await db.query(`select admin_save_category($1,'A','Category A','श्रेणी अ',2000,1)`, [PIN]);
await db.query(`select admin_save_category($1,'B','Category B','श्रेणी ब',1000,2)`, [PIN]);
await db.query(`select admin_save_category($1,'C','Category C','श्रेणी क',500,3)`, [PIN]);

const teams = [];
await test('team registration, duplicate phone, approval', async () => {
  for (const [i, name] of ['Tigers', 'Lions', 'Eagles'].entries()) {
    const r = await one(`select register_team($1) id`, [JSON.stringify({
      name, name_mr: name + ' मराठी', owner_name: 'Owner ' + i, phone: `98765 4321${i}`,
    })]);
    teams.push(r.id);
  }
  await fails(`select register_team($1)`, [JSON.stringify({ name: 'X', owner_name: 'Y', phone: '+91 9876543210' })], 'DUPLICATE_PHONE');
  await fails(`select register_team($1)`, [JSON.stringify({ name: 'X', owner_name: 'Y', phone: '123' })], 'INVALID_PHONE');
  assert.equal((await all(`select * from teams`)).length, 0, 'pending teams are hidden from the public');
  for (const id of teams) await db.query(`select admin_update_team($1,$2,'{"status":"approved"}')`, [PIN, id]);
  assert.equal((await all(`select * from teams`)).length, 3);
});

const players = [];
await test('player registration and approval needs a category', async () => {
  const cats = ['A', 'A', 'B', 'B', 'B', 'C', 'C', 'C'];
  for (const [i, cat] of cats.entries()) {
    const r = await one(`select register_player($1) id`, [JSON.stringify({
      name: 'Player ' + i, name_mr: 'खेळाडू ' + i, role: 'batter', phone: `912345678${i}`,
    })]);
    players.push({ id: r.id, cat });
  }
  await fails(`select register_player($1)`, [JSON.stringify({ name: 'Z', role: 'pilot', phone: '9000000000' })], 'check constraint');
  await fails(`select admin_update_player($1,$2,'{"status":"approved"}')`, [PIN, players[0].id], 'CATEGORY_REQUIRED');
  for (const p of players) {
    await db.query(`select admin_update_player($1,$2,$3)`, [PIN, p.id, JSON.stringify({ status: 'approved', category_code: p.cat })]);
  }
  const reg = (await one(`select admin_list_registrations($1) r`, [PIN])).r;
  assert.equal(reg.players.length, 8);
  assert.equal(reg.players[0].phone, '9123456780');
  assert.equal(new Set(reg.players.map((p) => p.lot_no)).size, 8, 'each player gets a lot number');
});

const state = () => one(`select * from auction_state`);
const bid = (team, amount = null) => one(`select admin_bid($1,$2,$3) amount`, [PIN, team, amount]);
const [T1, T2, T3] = teams;

await test('starts with the first category A player', async () => {
  await fails(`select admin_bid($1,$2)`, [PIN, T1], 'NO_PLAYER_ON_AUCTION');
  const r = await one(`select admin_start_player($1) id`, [PIN]);
  assert.equal(r.id, players[0].id);
  await fails(`select admin_start_player($1)`, [PIN], 'AUCTION_BUSY');
});

await test('bids open at base price and rise by the steps', async () => {
  assert.equal((await bid(T1)).amount, 2000);
  await fails(`select admin_bid($1,$2)`, [PIN, T1], 'ALREADY_LEADING');
  assert.equal((await bid(T2)).amount, 2500);
  assert.equal((await bid(T1)).amount, 3000);
  assert.equal((await bid(T2)).amount, 4000, 'step changes to 1000 from 3000');
  await fails(`select admin_bid($1,$2,$3)`, [PIN, T1, 4500], 'BID_TOO_LOW');
  assert.equal((await bid(T1, 6000)).amount, 6000, 'jump bid');
});

await test('undo bid goes back to the previous bid', async () => {
  await db.query(`select admin_undo_bid($1)`, [PIN]);
  const s = await state();
  assert.equal(s.current_bid, 4000);
  assert.equal(s.leading_team_id, T2);
});

await test('pause blocks bids', async () => {
  await db.query(`select admin_pause($1,true)`, [PIN]);
  await fails(`select admin_bid($1,$2)`, [PIN, T1], 'AUCTION_PAUSED');
  await db.query(`select admin_pause($1,false)`, [PIN]);
});

await test('reserve rule: must keep enough to fill the minimum squad', async () => {
  // T1 has 10000 and needs 1 more player after this one at min base 500,
  // so the most it can bid is 9500.
  await fails(`select admin_bid($1,$2,$3)`, [PIN, T1, 10000], 'RESERVE');
  assert.equal((await bid(T1, 9500)).amount, 9500);
});

await test('sell assigns the player and clears the block', async () => {
  await db.query(`select admin_sell($1)`, [PIN]);
  const p = await one(`select * from players where id=$1`, [players[0].id]);
  assert.equal(p.auction_status, 'sold');
  assert.equal(p.team_id, T1);
  assert.equal(p.sold_price, 9500);
  assert.equal((await state()).current_player_id, null);
  assert.equal((await one(`select count(*)::int n from auction_log where event='sold'`)).n, 1);
});

await test('over purse: T1 has 500 left', async () => {
  await one(`select admin_start_player($1) id`, [PIN]); // player 1 (A, base 2000)
  await fails(`select admin_bid($1,$2)`, [PIN, T1], 'OVER_PURSE');
  await bid(T2);
  await db.query(`select admin_sell($1)`, [PIN]);
});

await test('no bids means unsold; sell without bids is refused', async () => {
  const id = (await one(`select admin_start_player($1) id`, [PIN])).id;
  await fails(`select admin_sell($1)`, [PIN], 'NO_BIDS');
  await db.query(`select admin_mark_unsold($1)`, [PIN]);
  assert.equal((await one(`select auction_status from players where id=$1`, [id])).auction_status, 'unsold');
});

await test('squad full at max_squad', async () => {
  // Fill T3 to 3 players with cheap C players.
  for (const p of players.filter((x) => x.cat === 'C')) {
    await db.query(`select admin_start_player($1,$2)`, [PIN, p.id]);
    await bid(T3);
    await db.query(`select admin_sell($1)`, [PIN]);
  }
  await db.query(`select admin_start_player($1)`, [PIN]);
  await fails(`select admin_bid($1,$2)`, [PIN, T3], 'SQUAD_FULL');
  await db.query(`select admin_cancel_player($1)`, [PIN]);
});

await test('cannot reject a sold player or a team with players', async () => {
  await fails(`select admin_update_player($1,$2,'{"status":"rejected"}')`, [PIN, players[0].id], 'PLAYER_SOLD');
  await fails(`select admin_update_team($1,$2,'{"status":"rejected"}')`, [PIN, T1], 'TEAM_HAS_PLAYERS');
});

await test('revert a sale puts the player back in the queue', async () => {
  await db.query(`select admin_revert_sale($1,$2)`, [PIN, players[0].id]);
  const p = await one(`select * from players where id=$1`, [players[0].id]);
  assert.equal(p.auction_status, 'available');
  assert.equal(p.team_id, null);
});

await test('unsold round brings unsold players back', async () => {
  const n = (await one(`select admin_start_unsold_round($1) n`, [PIN])).n;
  assert.equal(n, 1);
  assert.equal((await state()).round, 2);
  await fails(`select admin_start_unsold_round($1)`, [PIN], 'NO_UNSOLD_PLAYERS');
});

await test('change PIN', async () => {
  await fails(`select admin_change_pin($1,'123')`, [PIN], 'PIN_TOO_SHORT');
  await db.query(`select admin_change_pin($1,'new-secret')`, [PIN]);
  assert.equal((await one(`select admin_login('new-secret') ok`)).ok, true);
  assert.equal((await one(`select admin_login($1) ok`, [PIN])).ok, false);
});

await test('reset auction wipes results', async () => {
  await fails(`select admin_reset_auction('new-secret','no')`, [], 'CONFIRM_REQUIRED');
  await db.query(`select admin_reset_auction('new-secret','RESET')`);
  assert.equal((await one(`select count(*)::int n from players where auction_status <> 'available'`)).n, 0);
  assert.equal((await state()).round, 1);
});

await test('closed registration is refused', async () => {
  await db.query(`select admin_update_settings('new-secret','{"player_registration_open":false}')`);
  await fails(`select register_player($1)`, [JSON.stringify({ name: 'Late', role: 'bowler', phone: '9999999999' })], 'REGISTRATION_CLOSED');
});

console.log(`\n${passed} tests passed`);
