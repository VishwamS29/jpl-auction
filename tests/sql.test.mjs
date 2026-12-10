// Runs supabase/schema.sql in an in-memory Postgres (PGlite) and walks
// through registration and a full auction, as the website (anon) would.
// Also checks that schema.sql can be re-run, and that upgrading a v1
// database with supabase/migrations keeps settings and the admin PIN.
// Usage: npm run test:sql
import { PGlite } from '@electric-sql/pglite';
import { pgcrypto } from '@electric-sql/pglite/contrib/pgcrypto';
import { readFileSync, readdirSync } from 'node:fs';
import assert from 'node:assert/strict';

const read = (p) => readFileSync(new URL('../' + p, import.meta.url), 'utf8');
const SCHEMA = read('supabase/schema.sql');
const MIGRATIONS = readdirSync(new URL('../supabase/migrations/', import.meta.url)).sort().map((f) => read('supabase/migrations/' + f));

async function freshDb() {
  const db = new PGlite({ extensions: { pgcrypto } });
  await db.exec(`create role anon nologin; create role authenticated nologin;`);
  return db;
}

let passed = 0;
async function test(name, fn) {
  await fn();
  passed++;
  console.log('  ok -', name);
}
function helpers(db) {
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
  return { one, all, fails };
}

// ---------------------------------------------------------------------
console.log('upgrade from v1');
{
  const db = await freshDb();
  const { one, fails } = helpers(db);
  await db.exec(read('tests/fixtures/schema-v1.sql'));
  // A v1 league with customised settings, a new PIN and a wicket-keeper.
  await db.query(`select admin_update_settings('change-me', '{"league_name":"Jolly Premier League","team_purse":100000,"min_squad":8,"max_squad":9}')`);
  await db.query(`select admin_update_settings('change-me','{"player_registration_open":true,"team_registration_open":true}')`);
  await db.query(`select admin_save_category('change-me','A','Category A','श्रेणी अ',1500,1)`);
  await db.query(`select admin_change_pin('change-me','my-secret-pin')`);
  await db.query(`select register_player('{"name":"Keeper","role":"wicket_keeper","phone":"9000000001"}')`);
  for (const m of MIGRATIONS) await db.exec(m);
  await db.exec(SCHEMA);
  await db.exec(SCHEMA); // re-runnable
  await db.exec(`set role anon`);

  await test('settings and PIN survive the upgrade', async () => {
    const s = await one(`select * from settings`);
    assert.equal(s.league_name, 'Jolly Premier League');
    assert.equal(s.team_purse, 100000);
    assert.equal(s.base_price, 1000, 'cheapest category price becomes the base price');
    assert.equal(s.min_squad, 10);
    assert.equal(s.max_squad, 10, 'max squad raised to at least 10');
    assert.equal(s.player_registration_open, false, 'registration closed until the admin opens it');
    assert.equal(s.team_registration_open, false);
    assert.equal((await one(`select admin_login('my-secret-pin') ok`)).ok, true);
    assert.equal((await one(`select admin_login('change-me') ok`)).ok, false);
  });
  await test('categories are gone and wicket-keepers became batters', async () => {
    await fails(`select * from categories`, [], 'does not exist');
    await fails(`select admin_save_category('my-secret-pin','B','B','',1,1)`, [], 'does not exist');
    const reg = (await one(`select admin_list_registrations('my-secret-pin') r`)).r;
    assert.equal(reg.players[0].role, 'batter');
    assert.equal('category_code' in reg.players[0], false);
    await db.query(`select admin_update_settings('my-secret-pin','{"player_registration_open":true}')`);
    await fails(`select register_player('{"name":"K2","role":"wicket_keeper","phone":"9000000002","photo_url":"https://x.test/p.jpg","agreed":true}')`, [], 'players_role_check');
  });
}

// ---------------------------------------------------------------------
console.log('new database');
const db = await freshDb();
const { one, all, fails } = helpers(db);
await db.exec(SCHEMA);
await db.exec(SCHEMA); // re-runnable
await db.exec(`set role anon`);
const PIN = 'change-me';
const OK = { photo_url: 'https://example.test/photo.jpg', agreed: true }; // compulsory photo + rules accepted

await test('defaults: base price 1000, minimum squad 10, registration closed', async () => {
  const s = await one(`select * from settings`);
  assert.equal(s.base_price, 1000);
  assert.equal(s.min_squad, 10);
  assert.equal(s.player_registration_open, false);
  assert.equal(s.team_registration_open, false);
  await fails(`select register_player($1)`, [JSON.stringify({ name: 'Early', role: 'bowler', phone: '9999999998' })], 'REGISTRATION_CLOSED');
  await fails(`select register_team($1)`, [JSON.stringify({ name: 'Early', owner_name: 'X', phone: '9999999998' })], 'REGISTRATION_CLOSED');
});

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

// League: purse 10000, base 500, squad 2-3.
await db.query(`select admin_update_settings($1, $2)`, [PIN, JSON.stringify({
  team_purse: 10000, base_price: 500, min_squad: 2, max_squad: 3,
  player_registration_open: true, team_registration_open: true,
  increments: [{ below: 3000, step: 500 }, { below: null, step: 1000 }],
})]);

const teams = [];
await test('team registration, duplicate phone, approval', async () => {
  for (const [i, name] of ['Tigers', 'Lions', 'Eagles'].entries()) {
    const r = await one(`select register_team($1) id`, [JSON.stringify({
      name, name_mr: name + ' मराठी', owner_name: 'Owner ' + i, phone: `98765 4321${i}`, agreed: true,
    })]);
    teams.push(r.id);
  }
  await fails(`select register_team($1)`, [JSON.stringify({ name: 'X', owner_name: 'Y', phone: '+91 9876543210', agreed: true })], 'DUPLICATE_PHONE');
  await fails(`select register_team($1)`, [JSON.stringify({ name: 'X', owner_name: 'Y', phone: '123', agreed: true })], 'INVALID_PHONE');
  await fails(`select register_team($1)`, [JSON.stringify({ name: 'X', owner_name: 'Y', phone: '9876500000' })], 'TERMS_REQUIRED');
  assert.equal((await all(`select * from teams`)).length, 0, 'pending teams are hidden from the public');
  for (const id of teams) await db.query(`select admin_update_team($1,$2,'{"status":"approved"}')`, [PIN, id]);
  const colors = (await all(`select color from teams order by created_at`)).map((r) => r.color);
  assert.equal(colors.length, 3);
  assert.equal(new Set(colors).size, 3, 'each team gets its own colour');
});

const players = [];
await test('player registration (photo and rules required) and approval', async () => {
  for (let i = 0; i < 8; i++) {
    const r = await one(`select register_player($1) id`, [JSON.stringify({
      name: 'Player ' + i, name_mr: 'खेळाडू ' + i, role: ['batter', 'bowler', 'all_rounder'][i % 3], phone: `912345678${i}`, ...OK,
    })]);
    players.push(r.id);
  }
  await fails(`select register_player($1)`, [JSON.stringify({ name: 'Z', role: 'wicket_keeper', phone: '9000000000', ...OK })], 'players_role_check');
  await fails(`select register_player($1)`, [JSON.stringify({ name: 'Z', role: 'bowler', phone: '9000000000', agreed: true })], 'PHOTO_REQUIRED');
  await fails(`select register_player($1)`, [JSON.stringify({ name: 'Z', role: 'bowler', phone: '9000000000', photo_url: OK.photo_url })], 'TERMS_REQUIRED');
  for (const id of players) await db.query(`select admin_update_player($1,$2,'{"status":"approved"}')`, [PIN, id]);
  const reg = (await one(`select admin_list_registrations($1) r`, [PIN])).r;
  assert.equal(reg.players.length, 8);
  assert.equal(reg.players[0].phone, '9123456780');
  assert.equal(reg.players[0].name_mr, 'खेळाडू 0');
  assert.deepEqual(reg.players.map((p) => p.lot_no), [1, 2, 3, 4, 5, 6, 7, 8], 'lot numbers in approval order');
});

await test('shuffle keeps one lot number per player', async () => {
  await db.query(`select admin_shuffle_lots($1)`, [PIN]);
  const lots = (await all(`select lot_no from players order by lot_no`)).map((r) => r.lot_no);
  assert.deepEqual(lots, [1, 2, 3, 4, 5, 6, 7, 8]);
});

const state = () => one(`select * from auction_state`);
const bid = (team, amount = null) => one(`select admin_bid($1,$2,$3) amount`, [PIN, team, amount]);
const lot = async (n) => (await one(`select id from players where lot_no = $1`, [n])).id;
const [T1, T2, T3] = teams;

await test('starts with lot 1', async () => {
  await fails(`select admin_bid($1,$2)`, [PIN, T1], 'NO_PLAYER_ON_AUCTION');
  const r = await one(`select admin_start_player($1) id`, [PIN]);
  assert.equal(r.id, await lot(1));
  await fails(`select admin_start_player($1)`, [PIN], 'AUCTION_BUSY');
});

await test('bids open at the base price and rise by the steps', async () => {
  assert.equal((await bid(T1)).amount, 500);
  await fails(`select admin_bid($1,$2)`, [PIN, T1], 'ALREADY_LEADING');
  assert.equal((await bid(T2)).amount, 1000);
  assert.equal((await bid(T1)).amount, 1500);
  assert.equal((await bid(T2)).amount, 2000);
  assert.equal((await bid(T1)).amount, 2500);
  assert.equal((await bid(T2)).amount, 3000);
  assert.equal((await bid(T1)).amount, 4000, 'step changes to 1000 from 3000');
  await fails(`select admin_bid($1,$2,$3)`, [PIN, T2, 4500], 'BID_TOO_LOW');
  assert.equal((await bid(T2, 6000)).amount, 6000, 'jump bid');
});

await test('undo bid goes back to the previous bid', async () => {
  await db.query(`select admin_undo_bid($1)`, [PIN]);
  const s = await state();
  assert.equal(s.current_bid, 4000);
  assert.equal(s.leading_team_id, T1);
});

await test('pause blocks bids', async () => {
  await db.query(`select admin_pause($1,true)`, [PIN]);
  await fails(`select admin_bid($1,$2)`, [PIN, T2], 'AUCTION_PAUSED');
  await db.query(`select admin_pause($1,false)`, [PIN]);
});

await test('max bid = purse left − base price × players still needed', async () => {
  // T2 has 10000, squad 0, minimum 2: after this player it still needs 1
  // more at the 500 base price, so the most it can bid is 9500.
  await fails(`select admin_bid($1,$2,$3)`, [PIN, T2, 10000], 'RESERVE');
  assert.equal((await bid(T2, 9500)).amount, 9500);
});

await test('sell assigns the player and clears the block', async () => {
  await db.query(`select admin_sell($1)`, [PIN]);
  const p = await one(`select * from players where id=$1`, [await lot(1)]);
  assert.equal(p.auction_status, 'sold');
  assert.equal(p.team_id, T2);
  assert.equal(p.sold_price, 9500);
  assert.equal((await state()).current_player_id, null);
});

await test('over purse: T2 has 500 left', async () => {
  await one(`select admin_start_player($1) id`, [PIN]);
  await bid(T2); // 500 is exactly what is left, and T2 then has its minimum 2
  await fails(`select admin_bid($1,$2,$3)`, [PIN, T2, 1500], 'ALREADY_LEADING');
  await bid(T1);
  await fails(`select admin_bid($1,$2)`, [PIN, T2], 'OVER_PURSE');
  await db.query(`select admin_sell($1)`, [PIN]);
});

await test('no bids means unsold; sell without bids is refused', async () => {
  const id = (await one(`select admin_start_player($1) id`, [PIN])).id;
  await fails(`select admin_sell($1)`, [PIN], 'NO_BIDS');
  await db.query(`select admin_mark_unsold($1)`, [PIN]);
  assert.equal((await one(`select auction_status from players where id=$1`, [id])).auction_status, 'unsold');
});

await test('squad full at max_squad', async () => {
  for (let i = 0; i < 3; i++) {
    await db.query(`select admin_start_player($1)`, [PIN]);
    await bid(T3);
    await db.query(`select admin_sell($1)`, [PIN]);
  }
  await db.query(`select admin_start_player($1)`, [PIN]);
  await fails(`select admin_bid($1,$2)`, [PIN, T3], 'SQUAD_FULL');
  await db.query(`select admin_cancel_player($1)`, [PIN]);
});

await test('cannot reject a sold player or a team with players', async () => {
  await fails(`select admin_update_player($1,$2,'{"status":"rejected"}')`, [PIN, await lot(1)], 'PLAYER_SOLD');
  await fails(`select admin_update_team($1,$2,'{"status":"rejected"}')`, [PIN, T2], 'TEAM_HAS_PLAYERS');
});

await test('revert a sale puts the player back in the queue', async () => {
  await db.query(`select admin_revert_sale($1,$2)`, [PIN, await lot(1)]);
  const p = await one(`select * from players where id=$1`, [await lot(1)]);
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
  await fails(`select register_player($1)`, [JSON.stringify({ name: 'Late', role: 'bowler', phone: '9999999999', ...OK })], 'REGISTRATION_CLOSED');
});

console.log(`\n${passed} tests passed`);
