# Changelog

## Unreleased — V1

- V1.1: Prisma 7 schema (§6) with the pg driver adapter, initial migration, idempotent seed of the prompt bank from `packages/content` (prompts by slug, answers, aliases; new prompts start as DRAFT). Seed prompts now declare `validitySource`. Verified on Neon (Frankfurt): 7 prompts, 120 answers, 211 aliases.
- V1.2: admin CLI (`pnpm --filter @anqa/api admin`): list/add/approve/retire prompts with the §10.3 approval gate, `schedule` (14-day look-ahead, §10.1 difficulty mix, no repeated category, fails loudly with the reason), `schedule show`/`clear`, past prompts marked `USED`. Dev-only `--allow-short-list` / `--allow-partial` overrides until V1.C content lands. `addDays` in `packages/shared`; seed and `prompts add` share one upsert.

## V0

- V0.1: pnpm monorepo, strict TypeScript, ESLint + Prettier, Vitest, GitHub Actions CI.
- V0.2: Arabic normalization (`normalizeAnswer`) with the §15 fixtures.
- V0.3: tiers, score bands, blended rarity share, scoring, histogram/percentile, fuzzy typo correction, share string, day boundaries in `DAY_TZ`.
- V0.4: Express API (in memory): `/today`, `/run/start`, `/run/:id/prompt/:n/show`, `/run/:id/answer`, `/run/:id/finish`; server-side timer with 3 s grace; one daily run per player; confirm-on-typo; 7 seeded prompts with priors and aliases.
- V0.5: Next.js RTL web app: home + how to play, play flow (circular timer, IME-safe input, correction prompt, tier reveal), results (score, band, per-prompt recap).
- V0.6: share block on the results screen (WhatsApp first, Telegram, X, native share, copy; link from `PUBLIC_BASE_URL` or the current origin); `pnpm serve` (production build + API + web) and `pnpm tunnel` (Cloudflare quick tunnel) for hosting the playtest from the owner's PC.
- V0.3 fix: any answer that is not `VALID` scores `odd` regardless of count (§8.5); letter-less input (digits only) is rejected before any lookup and can never be seeded; one-letter and short Latin-only inputs are rejected unless seeded; `TRUST_UNSEEN_ANSWERS` defaults to `false`, warns when on and is refused in production; `LG` added to the phone-brand seed.
- Unknown answers: anything not in the game's list is rejected as «❔ غير معروف» (retry while the timer runs; no accepted answer = timeout, 0). The `odd` (Stray, 15) tier is removed.
