# D.A.I.N.X. Nexus

Phase 1 command center for **Ranger** mission planning and **Warrior Defense**.

Ranger turns an owner-submitted objective into a structured plan, stores the mission in Cloudflare D1, and feeds the Production, Efficiency, Operations, and Intelligence panels. Warrior protects write and private-read APIs, rate-limits traffic, and records an audit feed in Control.

Merida (opportunity and growth) and Architect (designing and planning ways to build other AI systems) are planned future branches.

## Stack

- Plain HTML, CSS, and JavaScript dashboard
- Cloudflare Worker in `src/worker.js`
- D1 binding `DB`
- Workers AI binding `AI`
- Owner secret `OWNER_ACCESS_KEY`

## Local setup

```bash
npm install
cp .dev.vars.example .dev.vars
```

Edit `.dev.vars` and set a long random `OWNER_ACCESS_KEY`.

Apply the D1 migrations to the local database:

```bash
npx wrangler d1 migrations apply dainxranger --local
```

Start the Worker and dashboard:

```bash
npx wrangler dev
```

Open the local URL Wrangler prints, unlock with the owner passcode, and submit a Ranger mission.

If the Workers AI binding is unavailable in local development, Ranger returns a clearly labeled fallback plan.

## Create or reuse D1

This project binds the existing `dainxranger` database. To create a new database:

```bash
npx wrangler d1 create dainxranger
```

Copy the returned `database_id` into `wrangler.jsonc` under `d1_databases`.

Apply migrations remotely before relying on production persistence:

```bash
npx wrangler d1 migrations apply dainxranger --remote
```

`schema/001_init.sql` creates the original `missions` table. `schema/002_phase1.sql` adds priority, plan JSON, bottleneck JSON, and the `defense_events` audit table.

## Set the owner secret

```bash
npx wrangler secret put OWNER_ACCESS_KEY
```

Protected routes:

- `POST /api/ranger`
- `GET /api/missions`
- `PATCH /api/missions/:id`
- `GET /api/defense/events`
- `POST /api/auth/unlock`

Send the secret as `Authorization: Bearer <passcode>` or `X-Owner-Passcode`.

`GET /api/ranger/status` is public and returns only generic health metadata.

Optional CORS allow-list: set `ALLOWED_ORIGIN` to a comma-separated list of extra origins. Same-origin requests are always accepted. Wildcard `*` is not used.

## Deploy

```bash
npx wrangler deploy
```

Confirm the Worker has the `DB` and `AI` bindings and the `OWNER_ACCESS_KEY` secret.

## Tests

```bash
npm test
```

The suite checks auth rejection and acceptance, input validation, rate limiting, Warrior event logging, mission persistence, governance blocks, the labeled AI fallback, dashboard JavaScript syntax, and the installable PWA shell.

## Install as an app

The dashboard is a Progressive Web App. After deploy, open it in Chrome or Safari on a phone and use **Add to Home Screen**. The installed app launches standalone with the dark-green Nexus icons.

Public shell files (`/`, `/index.html`, `/styles.css`, `/script.js`, `/manifest.webmanifest`, and `/icons/*`) are cached network-first by `/sw.js`. `/api/*` requests, non-GET traffic, and any request carrying `Authorization` or `X-Owner-Passcode` always bypass the cache so Ranger and Warrior data stay off the device cache.

On supported browsers, a subtle **Install App** button appears in the header only when the install prompt is available.
