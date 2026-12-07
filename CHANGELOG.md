# Changelog

## Unreleased — V0

- V0.1: pnpm monorepo, strict TypeScript, ESLint + Prettier, Vitest, GitHub Actions CI.
- V0.2: Arabic normalization (`normalizeAnswer`) with the §15 fixtures.
- V0.3: tiers, score bands, blended rarity share, scoring, histogram/percentile, fuzzy typo correction, share string, day boundaries in `DAY_TZ`.
- V0.4: Express API (in memory): `/today`, `/run/start`, `/run/:id/prompt/:n/show`, `/run/:id/answer`, `/run/:id/finish`; server-side timer with 3 s grace; one daily run per player; confirm-on-typo; 7 seeded prompts with priors and aliases.
- V0.5: Next.js RTL web app: home + how to play, play flow (circular timer, IME-safe input, correction prompt, tier reveal), results (score, band, per-prompt recap).
