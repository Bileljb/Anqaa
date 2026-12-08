# عنقاء · Anqa

A daily Arabic rarity game: 7 prompts a day, the rarer your (valid) answer, the more points. Spec: [PROJECT_SPEC.md](PROJECT_SPEC.md).

## Status

Phase **V0 — prototype**: in-memory API, 7 hard-coded prompts, RTL play flow and results screen. No database, no accounts.

## Layout

```
apps/web          Next.js (App Router) + Tailwind, RTL, Arabic UI
apps/api          Express + TS, in-memory game engine (V0)
packages/shared   normalization, tiers, scoring, fuzzy matching, share string, API types
packages/content  V0 prompts with cold-start priors and aliases, banned words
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

## V0 notes

- No validity check yet (V1.11), so never-seen answers are trusted as valid (`TRUST_UNSEEN_ANSWERS=true`). Set it to `false` to score them as `odd` (15) like V1 will.
- State is in memory: restarting the API wipes today's runs and counts.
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
- The share text links to the page origin the player is on. Set `PUBLIC_BASE_URL` in `.env` to pin a fixed link instead.
