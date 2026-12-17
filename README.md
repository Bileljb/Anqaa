# عنقاء · Anqa

A daily Arabic rarity game: 7 prompts a day, the rarer your (valid) answer, the more points. Spec: [PROJECT_SPEC.md](PROJECT_SPEC.md).

## Status

Phase **V1 — public MVP**, in progress. Postgres (Neon) and Redis (Upstash) back the API. The game, result screen, protection, analytics, site pages and SEO are built (V1.1–V1.11). Still open: hosting and launch, content (V1.C) and the V1 acceptance checks. See [CHANGELOG.md](CHANGELOG.md).

## Layout

```
apps/web          Next.js (App Router) + Tailwind, RTL, Arabic UI
apps/api          Express + TS, in-memory game engine (V0)
packages/shared   normalization, tiers, scoring, fuzzy matching, share string, API types
packages/content  prompt bank with priors and aliases, banned words; sky-theme sprites and colors
```

## Develop

Requires Node ≥ 20 and pnpm 10.

```sh
pnpm install
cp .env.example .env      # optional; defaults work for local dev
pnpm dev                  # api on :4000, web on :3000
```

Open http://localhost:3000. To playtest on a phone on the same Wi-Fi, open `http://<your-PC-LAN-IP>:3000`.

Checks (CI runs the same): `pnpm lint && pnpm typecheck && pnpm test`

### Database (V1)

Postgres runs on [Neon](https://neon.tech) (free tier); Prisma 7 lives in `apps/api/prisma`.

1. Create a Neon project and copy its **direct** connection string (host without `-pooler`) into `DATABASE_URL` in `.env` (not `.env.example`, which is committed), and change `sslmode=require` to `sslmode=verify-full`. This is the main database.
2. Create a `dev` branch in Neon and put its direct URL in `DEV_DATABASE_URL`. The seed writes there and refuses the main database.
3. Apply migrations (to each database) and seed:

```sh
pnpm --filter @anqa/api db:deploy                              # migrate the main database
DATABASE_URL=<dev url> pnpm --filter @anqa/api db:deploy       # migrate the dev branch
pnpm --filter @anqa/api db:seed       # upsert prompts, answers and aliases into the dev branch
pnpm --filter @anqa/api db:seed:prod  # the same into the main database, on purpose
```

The DB integration tests (`apps/api/src/db/prisma-store.test.ts`) run when `TEST_DATABASE_URL` is set: create a `test` branch in Neon, put its direct URL there, and apply migrations to it with `DATABASE_URL=<test url> pnpm --filter @anqa/api db:deploy` if it was branched before the latest migration. They create and delete their own data, refuse to run against the main `DATABASE_URL`, and CI skips them.

After changing `schema.prisma`, create a migration with `pnpm --filter @anqa/api db:migrate`. The generated client (`apps/api/generated`) is not committed; `pnpm typecheck` regenerates it.

### Admin CLI (V1.2)

Prompt bank and daily sets (§10.3). Run from the repo root:

```sh
pnpm --filter @anqa/api admin prompts list [--status APPROVED]
pnpm --filter @anqa/api admin prompts add prompts.json        # SeedPrompt shape; only DRAFT prompts can change
pnpm --filter @anqa/api admin prompts approve <slug>...       # DRAFT -> APPROVED behind the §10.3 gate
pnpm --filter @anqa/api admin prompts retire <slug>...
pnpm --filter @anqa/api admin prompts recycle                # dev only: USED -> APPROVED, to replay the 7 V0 prompts
pnpm --filter @anqa/api admin schedule                        # fill today + the next 13 days
pnpm --filter @anqa/api admin schedule show
pnpm --filter @anqa/api admin schedule clear 2026-12-20       # future days only
```

`schedule` picks 7 `APPROVED` prompts per day (positions 1–2 easy, 3–5 medium, 6–7 narrow, no category twice), oldest approval first, and marks them `SCHEDULED`. Prompts from finished days become `USED`. If the 14 days cannot all be filled, it exits 1, says why, and schedules nothing.

Until V1.C content lands, two dev-only flags (refused with `NODE_ENV=production`) let the 7 V0 prompts through (`prompts recycle` then `schedule --days 1 --allow-partial` gives a dev set for today): `approve --allow-short-list` waives the 30-answer minimum for `CLOSED_LIST` prompts, and `schedule --allow-partial` writes the days it can fill (it still exits 1 and warns).

### Feedback and suggestions

The result screen asks for a 1–5 rating of the set and offers a prompt-suggestion box (Turnstile-checked; 5 per player per hour). Read them with:

```sh
pnpm --filter @anqa/api admin feedback [--days 14]          # ratings and average per day
pnpm --filter @anqa/api admin suggestions list [--status new]
pnpm --filter @anqa/api admin suggestions mark <done|rejected> <id>...
```

### Validity and the review queue (V1.11)

An answer is valid only if a source confirms it (§8.3.1): the seeded list, a Wikidata import or an admin. Anything else is rejected as «غير معروف» and counted in the review queue (normalized key only, flushed every 60 s). A typo gets a "هل تقصد…؟" confirmation only when exactly one answer is within reach (its spellings count as one, and are typo targets too). No LLM in V1.

After a normalization change, bring stored keys up to date before seeding or importing (the game itself folds them as it loads a day):

```sh
pnpm --filter @anqa/api admin rekey            # list the rows that would change
pnpm --filter @anqa/api admin rekey --apply
```

```sh
pnpm --filter @anqa/api admin review list [--prompt arab-city] [--min 3]
pnpm --filter @anqa/api admin review accept arab-city شفشاون            # new VALID answer, prior 0.001 (--prior to change)
pnpm --filter @anqa/api admin review alias arab-city "cairo city" القاهرة  # another spelling
pnpm --filter @anqa/api admin review reject arab-city xyzzy               # INVALID: «غير صالح»
```

Reference lists from Wikidata (`packages/content/wikidata/*.rq` holds the queries and documents the expected variables). Each query must return `?links` (`wikibase:sitelinks`): the item's Wikipedia sitelink count sets its prior (spec §8.4). Always review the dry run first:

```sh
pnpm --filter @anqa/api wikidata arab-city ../../packages/content/wikidata/arab-city.rq --dry-run cities.csv
pnpm --filter @anqa/api wikidata arab-city ../../packages/content/wikidata/arab-city.rq
```

The import only adds answers and spellings; existing ones are never changed, except that Wikidata answers imported without sitelinks get them (and a prior, if they have none). Live players see review and import changes within 60 s.

### Redis (V1.4)

Live answer counts and the score distribution live in [Upstash](https://upstash.com) Redis (free tier). Put the database's TCP URL (`rediss://default:…@….upstash.io:6379`, not the `redis-cli` command) in `REDIS_URL`. Counts are flushed to Postgres (`AnswerCount`) every 60 s and on shutdown; if Redis loses its data, counts are rebuilt from Postgres. Without `REDIS_URL` the dev API keeps counts in memory (refused in production). The Redis integration tests (`apps/api/src/db/redis-counters.test.ts`) run when `REDIS_URL` is set, under a throwaway `test:` key prefix.

### Priors (V1.4)

Cold-start priors (§8.4) are hand estimates for now (no LLM in V1):

```sh
pnpm --filter @anqa/api priors check                  # answers without a prior, prompts summing above 1
pnpm --filter @anqa/api priors export priors.csv      # UTF-8 CSV: slug, matchKey, display, priorShare
pnpm --filter @anqa/api priors import priors.csv [--normalize]
```

Priors of `USED` and `RETIRED` prompts are frozen. The API picks up changes within 60 s.

### Result screen and OG image (V1.5)

After finishing, players see the score bell curve with their marker, "better than X% of today's players" with the sample size, how many others chose each of their answers, and the top 5 answers per prompt (banned words filtered). Link previews use the static [apps/web/public/og.png](apps/web/public/og.png). After changing its design or strings, regenerate it with `pnpm --filter @anqa/web og` (needs an Arabic-capable system font) and commit the PNG. Set `PUBLIC_BASE_URL` so `og:image` is an absolute public URL; without it, Next falls back to `localhost`.

Below the share buttons: streak, games played, average and best score, kept per device in `localStorage` (`anqa.history`, day number → score; synced with accounts in V2.1), and a countdown to the next set from the server's `resetsAt`.

### Protection (V1.7)

- **Turnstile** on `run/start`: set `TURNSTILE_SITE_KEY` (web) and `TURNSTILE_SECRET` (API) from a free Cloudflare Turnstile widget; the secret is required in production. Cloudflare's test keys (in `.env.example`) always pass, for local checks. If Cloudflare cannot be reached, starts are let through (logged).
- **Rate limits** live in the API process (no Redis commands): 600 req/min per IP overall, 30 starts per IP and 10 per player per 10 min, 120 play calls per player per minute; over the limit is 429 with `Retry-After`. Behind proxies, set `TRUST_PROXY` (hop count or addresses) so the limits see the player's IP.
- **`/today` caching**: `max-age` up to 30 s and `s-maxage` up to 60 s, never past the daily reset.
- The Cloudflare zone (WAF, edge cache) needs a custom domain and waits for one.

### Analytics, errors and privacy (V1.8)

- **Umami** (cookieless): set `UMAMI_WEBSITE_ID` (and `UMAMI_SRC` when self-hosting). Events: `run_start`, `prompt_answered{tier}`, `run_finish{score}`, `share_click{channel}`; never answers or free text. Players can opt out on `/privacy`.
- **Sentry**: `SENTRY_DSN` (API) and `SENTRY_DSN_WEB` (browser, loaded lazily). Bodies, headers, cookies, query strings, user info and stack-frame variables are not collected, so raw answers never reach Sentry.
- `/privacy` explains what is stored; a one-time notice on the home page links to it. Personalised ads will need a certified consent platform first (§13).

### Site pages (V1.9)

`/how-to-play`, `/about`, `/contact`, `/privacy` and `/terms` are static, server-rendered and linked from the footer on every page. Their text lives in `apps/web/src/i18n/ar-pages.ts`. Set `CONTACT_EMAIL` before launch (until then `/contact` points to the in-game suggestion box). `apps/web/public/ads.txt` is a comment-only placeholder until AdSense (V2).

### SEO (V1.10)

The content pages are static HTML with unique titles and descriptions, canonical URLs, Open Graph and Twitter tags (`apps/web/src/lib/seo.ts`). `/play` is `noindex`, and `robots.txt` disallows `/play`, `/api/` and `/admin`. `sitemap.xml` lists the indexable pages. Both use `PUBLIC_BASE_URL`, so set it before building for production. For Search Console, add the site as a URL-prefix property, put the HTML-tag token in `GOOGLE_SITE_VERIFICATION`, rebuild, verify, then submit `/sitemap.xml`. To check the SEO score: `npx lighthouse <url> --only-categories=seo` (target ≥ 90).

### End-to-end tests

`pnpm test:e2e` runs Playwright (`e2e/`) at 360×800: home RTL and no-JS content, a full run to the result screen, share and copy text, the IME Enter guard, and unknown-answer retry. It starts an in-memory API (`pnpm --filter @anqa/api e2e-server`, V0 seed prompts, no DB) on :4100 and a production web build on :3100. Locally, `PW_CHANNEL=msedge pnpm test:e2e` uses the installed Edge; otherwise run `pnpm exec playwright install chromium` once. CI runs it as a separate job. The web build goes to `apps/web/.next-e2e` (`NEXT_DIST_DIR`), so it never touches a running dev server. It also checks each sky zone (§9.1) at 360 and 1600 px on `/sky-preview?m=<metres>` (`&rm=1` reduced motion, `&moment=legend|gem|zone-crossing`), a page that exists only when the web server runs with `SKY_PREVIEW=1`; screenshots land in `test-results/`.

### Load tests

[k6](https://k6.io) scripts for the V1 targets: `k6 run -e BASE_URL=https://<web> scripts/load/today.js` (100 req/s on `/api/today`, through the CDN) and `k6 run -e BASE_URL=https://<api> scripts/load/answer.js` (50 req/s on `/answer`). Run the answer test only against a staging API, with Turnstile test keys and the load machine's IP in `RATE_LIMIT_EXEMPT_IPS`, because it creates real runs. Not run yet: there is no deployment.

### Content (V1.C)

The prompt bank is `PROMPT_BANK` in `packages/content` (V0 plus the V1 drafts in `v1-easy.ts`, `v1-medium.ts`, `v1-hard.ts`); `pnpm --filter @anqa/api db:seed` loads it into the dev branch (`db:seed:prod` into the main database), and new prompts arrive as DRAFT. Review a prompt with `admin prompts list --status DRAFT` and `priors export review.csv`, fix the source file, re-seed, then `admin prompts approve <slug>`. Content tests check every prompt for alias collisions, priors summing to at most 1, letter rules and the 30-answer gate. 59 prompts cover about 7 days (medium prompts are the bottleneck); the 14-day look-ahead needs about 98.

### Sky scene and sprites

The play screens sit on a canvas sky ([apps/web/src/sky/](apps/web/src/sky/), loaded lazily): an altitude gradient, parallax clouds, stars and the player's bird, which climbs 10 m per point (`METERS_PER_POINT`). It renders at a third of the screen resolution, scaled up pixelated; with `prefers-reduced-motion` it draws still frames only, and it pauses while the tab is hidden. Sprites are palette + string grids in `packages/content/src/sprites.ts`; tier colors and sky stops are in `theme.ts`, where a test keeps every tier color AA-readable on every sky color. The web app imports only `@anqa/content/sprites` and `@anqa/content/theme` (ESLint blocks the package root, which holds the answers). To switch to drawn art, load a PNG sheet and build the atlas with `sheetAtlas` instead of `gridAtlas`. Sound is synthesized with Web Audio and off by default.

### Party rooms (§9.2)

Private live rooms for 2 to 5 friends or family at `/party`: create a room (nickname and player count) or join by code or link. The host starts; 7 rounds of 30 s on random prompts the daily game already used (approved ones top the pool up early on), never today's or a future set. Answers go through the solo validity gate and are scored against priors and all-time daily counts; party answers are never counted. Each round ends when everyone present has answered or at the deadline, then everyone's answers show for 8 s; the podium has a rematch button and a WhatsApp share.

Rooms live in the API process's memory (no Redis commands): **run one API instance** while party rooms are on, and a restart closes open rooms. Clients poll `GET /api/party/:code` once a second. Turnstile on room creation, rate limits per IP and player, at most 3 open rooms per IP, rooms expire 2 h after the last activity.

## Game notes

- The API serves the `DailySet` scheduled for today (`admin schedule`); with none, `/today` and `/run/start` answer 503 and the web app says to come back later. Runs, answers and counts live in Postgres (counts move to Redis in V1.4).
- No validity check yet (V1.11). Only seeded answers and aliases are `VALID` and score; anything else is rejected as «❔ غير معروف» (even real words) and the player can retry until the timer runs out (then 0). One-letter, letter-less or Latin-only inputs under 3 characters are rejected (unless they are a seeded answer, e.g. `LG`). Answers sent less than 400 ms after the prompt is shown are refused (§8.7).
- Accepted answers and finished runs carry an HMAC receipt (`RECEIPT_SECRET`; a random one with a warning outside production).
- Prompt priors in `packages/content/src/v0-prompts.ts` are hand estimates and need native-speaker review.

## Hosting the playtest (V0.6)

V0 runs on the owner's PC and is exposed through a [Cloudflare quick tunnel](https://developers.cloudflare.com/cloudflare-one/connections/connect-networks/do-more-with-tunnels/trycloudflare/), with no account needed. The web app proxies `/api/*` to the local API, so one tunnel serves both.

One-time: `winget install --id Cloudflare.cloudflared`

Then, in two terminals:

```sh
pnpm serve     # builds the web app, then runs api :4000 + web :3000 in production mode
pnpm tunnel    # prints https://<random>.trycloudflare.com — share that link
```

- The game only works while the PC is on and both commands are running. Turn off sleep for the playtest.
- The quick-tunnel URL changes every time `pnpm tunnel` restarts, so send the new link after a restart.
- Restarting `pnpm serve` wipes today's runs and rarity counts (state is in memory).
- The share text links to the page origin the player is on. Set `PUBLIC_BASE_URL` in `.env` to pin a fixed link instead (it also makes the link-preview image absolute).
