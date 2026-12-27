# D.A.I.N.X. Nexus

Phase 3 command center for **Ranger** mission planning, **Merchant** opportunity, content-queue, Brand Vault, and social-launch work, and **Warrior Defense**.

Ranger turns an owner-submitted objective into a structured plan, stores the mission in Cloudflare D1, and feeds the Production, Efficiency, Operations, and Intelligence panels. Merchant generates a concrete opportunity, offer, audience, monetization model, marketing channel, and launch plan, then persists it in D1. Phase 3 adds the Faces of the Unspoken content queue: the original 60-post bank, custom uploads, quote-card export, and a social dispatch seam. Warrior protects write and private-read APIs, rate-limits traffic, and records an audit feed in Control.

Architect remains the planned future branch for designing and planning ways to build other AI systems.

## Stack

- Plain HTML, CSS, and JavaScript dashboard
- Cloudflare Worker in `src/worker.js`
- Shared AI router in `src/ai-engine.js`
- D1 binding `DB`
- Workers AI binding `AI`
- Owner secret `OWNER_ACCESS_KEY`
- Optional OpenRouter secret `OPENROUTER_API_KEY`
- Optional model override `OPENROUTER_MODEL` (defaults to `openai/gpt-4o-mini`)

When `OPENROUTER_API_KEY` is present, Ranger and Merchant call OpenRouter first. If the key is missing, the request times out, OpenRouter rate-limits or errors, the router falls back to Workers AI (`@cf/meta/llama-3.1-8b-instruct`). If Workers AI is unavailable, the API returns a clearly labeled local fallback. Responses and UI badges report `openrouter`, `workers-ai`, or `fallback`. The OpenRouter key is never returned.

## Local setup

```bash
npm install
cp .dev.vars.example .dev.vars
```

Edit `.dev.vars` and set a long random `OWNER_ACCESS_KEY`. Add `OPENROUTER_API_KEY` only if you want local OpenRouter calls.

Apply the D1 migrations to the local database:

```bash
npx wrangler d1 migrations apply dainxranger --local
```

Start the Worker and dashboard:

```bash
npx wrangler dev --local
```

Open the local URL Wrangler prints, unlock with the owner passcode, submit a Ranger mission, and generate a Merchant opportunity.

If neither OpenRouter nor Workers AI is available in local development, both modules return a clearly labeled fallback.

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

`schema/001_init.sql` creates the original `missions` table. `schema/002_phase1.sql` adds priority, plan JSON, bottleneck JSON, and the `defense_events` audit table. `schema/003_phase2_merchant.sql` creates `merchant_opportunities`. `schema/004_phase3_content_queue.sql` creates `merchant_content_queue`. `schema/005_brand_vault.sql` creates `merchant_brand_vault` and seeds Faces of the Unspoken and D.A.I.N.X. Media brand assets.

## Set secrets

```bash
npx wrangler secret put OWNER_ACCESS_KEY
npx wrangler secret put OPENROUTER_API_KEY
```

`OPENROUTER_API_KEY` is optional. Without it, the Worker uses Workers AI or the labeled fallback.

Protected routes:

- `POST /api/ranger`
- `GET /api/missions`
- `PATCH /api/missions/:id`
- `GET /api/defense/events`
- `POST /api/auth/unlock`
- `GET /api/merchant/opportunities`
- `POST /api/merchant/opportunities`
- `PATCH /api/merchant/opportunities/:id`
- `GET /api/merchant/content`
- `POST /api/merchant/content`
- `POST /api/merchant/content/seed-unspoken`
- `PATCH /api/merchant/content/:id`
- `DELETE /api/merchant/content/:id`
- `POST /api/merchant/content/:id/dispatch`
- `GET /api/merchant/vault`
- `POST /api/merchant/vault`
- `PATCH /api/merchant/vault/:id`
- `DELETE /api/merchant/vault/:id`

Send the owner secret as `Authorization: Bearer <passcode>` or `X-Owner-Passcode`.

`GET /api/ranger/status` is public and returns generic health metadata, including `merchant: "ACTIVE"`, `openrouter_configured`, and `social_dispatch_configured` as booleans. Secrets are never returned.

Optional social dispatch secrets: `SOCIAL_POST_WEBHOOK_URL` and `SOCIAL_POST_WEBHOOK_TOKEN`. If the webhook URL is unset, dispatch marks items `ready` for manual posting. Cron triggers run at 12:11 UTC and 00:11 UTC, which is 6:11 AM and 6:11 PM America/Chicago during CST (UTC-6). An R2 binding named `MEDIA_BUCKET` is optional and is not required for deploy.

Optional CORS allow-list: set `ALLOWED_ORIGIN` to a comma-separated list of extra origins. Same-origin requests are always accepted. Wildcard `*` is not used.

## Deploy

```bash
npx wrangler deploy
```

Confirm the Worker has the `DB` and `AI` bindings and the `OWNER_ACCESS_KEY` secret. Keep `OPENROUTER_API_KEY` configured on the Worker if OpenRouter should stay primary.

## Tests

```bash
npm test
```

The suite checks auth rejection and acceptance, input validation, rate limiting, Warrior event logging, mission persistence, governance blocks, OpenRouter primary routing with Workers AI and labeled fallback, Merchant create/list/status persistence, the verbatim 60-post content bank and idempotent seed, content-queue Warrior protection, custom posts, dispatch, scheduled handling, Brand Vault list/filter/create/patch/delete, dashboard JavaScript syntax, and the installable PWA shell.

## Install as an app

The dashboard is a Progressive Web App. After deploy, open it in Chrome or Safari on a phone and use **Add to Home Screen**. The installed app launches standalone with the dark-green Nexus icons.

Public shell files (`/`, `/index.html`, `/styles.css`, `/script.js`, `/manifest.webmanifest`, and `/icons/*`) are cached network-first by `/sw.js`. `/api/*` requests, including `/api/merchant/*`, non-GET traffic, and any request carrying `Authorization` or `X-Owner-Passcode` always bypass the cache so Ranger, Merchant, and Warrior data stay off the device cache.

On supported browsers, a subtle **Install App** button appears in the header only when the install prompt is available.
