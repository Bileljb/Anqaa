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

- No validity check yet (V1.5), so never-seen answers are trusted as valid (`TRUST_UNSEEN_ANSWERS=true`). Set it to `false` to score them as `odd` (15) like V1 will.
- State is in memory: restarting the API wipes today's runs and counts.
- Prompt priors in `packages/content/src/v0-prompts.ts` are hand estimates and need native-speaker review.
