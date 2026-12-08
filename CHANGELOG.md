# Changelog

## Unreleased — V1

- V1.1: Prisma 7 schema (§6) with the pg driver adapter, initial migration, idempotent seed of the prompt bank from `packages/content` (prompts by slug, answers, aliases; new prompts start as DRAFT). Seed prompts now declare `validitySource`. Verified on Neon (Frankfurt): 7 prompts, 120 answers, 211 aliases.
- V1.2: admin CLI (`pnpm --filter @anqa/api admin`): list/add/approve/retire prompts with the §10.3 approval gate, `schedule` (14-day look-ahead, §10.1 difficulty mix, no repeated category, fails loudly with the reason), `schedule show`/`clear`, past prompts marked `USED`. Dev-only `--allow-short-list` / `--allow-partial` overrides until V1.C content lands. `addDays` in `packages/shared`; seed and `prompts add` share one upsert.
- V1.3: the run API runs on Postgres through a `GameStore` (Prisma store; in-memory store for unit tests). Today's `DailySet` is loaded and cached for 60 s (503 when none is scheduled). Prompts are settled by conditional updates, so racing or replayed answers can never settle a prompt twice, and answers after deadline + 3 s are timeouts. One run per player (unique constraint, safe under racing starts). Answers under 400 ms are refused (`too_fast`). HMAC-SHA256 receipts on accepted answers (round = position) and on finish (round 0); `RECEIPT_SECRET` is required in production. Counts in `AnswerCount` until V1.4. DB integration tests run on a Neon test branch (`TEST_DATABASE_URL`). Removed `TRUST_UNSEEN_ANSWERS` (V0 playtest flag) and the in-memory promote hook (V1.11 brings the review queue).
- V1.4: live counts in Redis (Upstash): one Lua call per accepted answer, keys per daily set with a 3-day expiry, rebuilt from Postgres when missing. Flush job copies changed prompts to `AnswerCount` every 60 s and on shutdown (never lowers a stored count); an idle server sends no commands. Score distribution in Redis (sorted set + 20-bin histogram) for percentile and histogram. Answers claim the prompt in Postgres, count in Redis, then settle; a counting failure frees the prompt for a retry. `REDIS_URL` required in production. `generate-prior.ts` (`pnpm --filter @anqa/api priors`) without an LLM: check, CSV export, import with `--normalize`.

## V0

- V0.1: pnpm monorepo, strict TypeScript, ESLint + Prettier, Vitest, GitHub Actions CI.
- V0.2: Arabic normalization (`normalizeAnswer`) with the §15 fixtures.
- V0.3: tiers, score bands, blended rarity share, scoring, histogram/percentile, fuzzy typo correction, share string, day boundaries in `DAY_TZ`.
- V0.4: Express API (in memory): `/today`, `/run/start`, `/run/:id/prompt/:n/show`, `/run/:id/answer`, `/run/:id/finish`; server-side timer with 3 s grace; one daily run per player; confirm-on-typo; 7 seeded prompts with priors and aliases.
- V0.5: Next.js RTL web app: home + how to play, play flow (circular timer, IME-safe input, correction prompt, tier reveal), results (score, band, per-prompt recap).
- V0.6: share block on the results screen (WhatsApp first, Telegram, X, native share, copy; link from `PUBLIC_BASE_URL` or the current origin); `pnpm serve` (production build + API + web) and `pnpm tunnel` (Cloudflare quick tunnel) for hosting the playtest from the owner's PC.
- V0.3 fix: any answer that is not `VALID` scores `odd` regardless of count (§8.5); letter-less input (digits only) is rejected before any lookup and can never be seeded; one-letter and short Latin-only inputs are rejected unless seeded; `TRUST_UNSEEN_ANSWERS` defaults to `false`, warns when on and is refused in production; `LG` added to the phone-brand seed.
- Unknown answers: anything not in the game's list is rejected as «❔ غير معروف» (retry while the timer runs; no accepted answer = timeout, 0). The `odd` (Stray, 15) tier is removed.
