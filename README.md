# JPL Auction (P1)

Player and team registration plus a live player auction for the league, in
English and Marathi. Phase 1 covers only the auction. Scoring, the
leaderboard and player stats come later.

| Link | Who | What |
| --- | --- | --- |
| `…/register/player` | Players | Register with name, mobile, role (batter, bowler, all-rounder) and a compulsory face photo |
| `…/register/team` | Team owners | Register a team with an optional logo. Each team gets its own colour automatically |
| `…/live` | Everyone | Read-only live auction: player on the block, bid, leading team, every purse and squad |
| `…/admin` | Organisers only (PIN) | Approve registrations, set the rules, run the auction |

Both forms list the tournament rules and need an "I agree" tick; the rule text lives in `src/lib/i18n.tsx` (`rules.player.*`, `rules.team.*`).

Names are typed in English only. The Marathi spelling is filled in
automatically (Google transliteration, "Rohan Patil" → "रोहन पाटील") and shown
while typing. The admin can correct it under **Registrations → Edit**. Old
`#/…` links still work and move to the clean address.

**Stack:** React + Vite on GitHub Pages (free), with Supabase (free tier) for
the database, live updates and photo storage.

## How the auction works

- Only the admin places bids, with one tap per team (or keys 1–9 on a laptop). Owners just watch.
- The first bid is the base price (the same for every player). Each bid after that goes up by the configured step, for example +500 below 5,000 and +1,000 above it. A jump bid lets you enter a bigger amount.
- The database refuses a bid when:
  - the team's squad is full,
  - the bid is more than the team's purse left, or
  - the bid would leave the team unable to pay the base price for every player it still needs to reach the minimum squad (the **reserve rule**). The highest bid allowed is *purse left − base price × (minimum squad − squad − 1)*. With a 100,000 purse, base price 1,000 and minimum squad 10, the first player can go up to 91,000.
  
  The admin screen greys out those teams and shows the reason.
- **Sold** asks for confirmation. **Unsold** and **Undo last bid** are one tap. **Revert** under *Recent results* undoes a finished sale.
- When the queue is empty, **Start unsold round** brings unsold players back.
- Players are auctioned by lot number (approval order). *Shuffle auction order* randomises it.
- Phone numbers are stored separately and only the admin screen can read them.

## One-time setup (about 15 minutes)

### 1. Supabase

1. Create a free project at <https://supabase.com>. A Mumbai (ap-south-1) region is closest.
2. Open **SQL Editor → New query**, paste all of [`supabase/schema.sql`](supabase/schema.sql) and click **Run**.
3. Run a second query with [`supabase/supabase-extras.sql`](supabase/supabase-extras.sql), which sets up photo storage and live updates.
4. Upgrading a project set up with an older version? Run the files in [`supabase/migrations/`](supabase/migrations) you haven't run yet, then `schema.sql` again. Nothing is lost.
5. In **Project Settings → API**, copy the **Project URL** and the **anon public** key.

### 2. Run it on your computer

```powershell
npm install
copy .env.example .env.local   # then paste the URL and anon key into .env.local
npm run dev
```

Open the address it prints and go to `/admin`. The starting PIN is
**`change-me`**. Change it right away under **Settings → Change PIN** (6 or
more characters).

### 3. Publish on GitHub Pages

1. Create a repository on GitHub and push this folder to its `main` branch.
2. In the repo, go to **Settings → Secrets and variables → Actions → Variables** and add `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY`. The anon key is meant to be public, so a variable is fine.
3. In **Settings → Pages**, set **Source: GitHub Actions**.
4. Every push to `main` runs the database tests, builds the site and publishes it to `https://<your-user>.github.io/<repo>/`. The admin screen's **Links to share** card shows the exact links.

## Before the auction day

1. Under **Settings**, set the purse, base price, minimum and maximum squad, and bid steps. Registration starts **closed**: tick *Player registration open* and *Team registration open* when you are ready to share the forms. Until then the forms are hidden from the home page and refuse sign-ups.
2. Under **Registrations**, approve the players. Approve the teams too. A team can have its own purse if needed.
3. Untick both registration boxes in **Settings** to close registration.
4. Do a dry run with real data. Then use **Settings → Reset all auction results** (type `RESET`) to clear the dry run.
5. Share the `/live` link in the WhatsApp group. Keep `/admin` private.

**At the venue:** the admin laptop and everyone's phones need internet (mobile
data or a hotspot). If the connection drops, the live page reconnects by
itself and also refreshes every 15 seconds. Supabase's free tier allows 200
people connected live at the same time, which covers this league.

## Try it without Supabase

```powershell
npm run demo
```

This starts a local demo at <http://localhost:5199> with 6 sample teams and 64
sample players (PIN `change-me`). It runs the real database script in memory,
and everything resets when you stop it. Photo upload doesn't work in the demo,
and other tabs update every 15 seconds instead of instantly.

## Tests

```powershell
npm run test:sql
```

These tests run `supabase/schema.sql` in an in-memory Postgres and check
registration, approvals, bid steps, jump bids, undo, pause, the reserve, purse
and squad-full rules, selling, unsold rounds, revert, PIN change, reset and
that the public site can't read phone numbers or write tables.

## Known limits

- The admin PIN check has no lockout after wrong attempts. Use a PIN of 8 or more characters that isn't easy to guess.
- Anyone with the registration link can submit entries. Spam goes to **Pending**, where you can reject it.
- Photos are resized to 600 px on the phone before upload, with a 2 MB limit per file.

## Project layout

```
supabase/schema.sql          tables, security rules, auction rules, admin functions
supabase/supabase-extras.sql realtime + photo storage (Supabase only)
src/pages/                   Home, registration forms, Live, Admin (Auction / Registrations / Settings)
src/lib/rules.ts             same bidding rules on the client, to grey out buttons
src/lib/i18n.tsx             all English and Marathi text
tests/                       SQL tests and the local demo server
```
