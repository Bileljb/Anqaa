# CLAUDE.md

Source of truth: [PROJECT_SPEC.md](PROJECT_SPEC.md). Current phase: **V1 (public MVP)**. The V0.7 playtest gate was overridden by the owner on 2026-12-08.

## Working agreement (from PROJECT_SPEC §0)

1. Work one phase at a time, in order (V0 → V1 → V2 → V3 → V4). Never build features from a later phase early.
2. Before each phase, write a short plan listing the task IDs and wait for the owner's go-ahead on anything marked **DECISION**.
3. Reference task IDs in commit messages: `V1.4: server-side prompt timer`.
4. A task is done only when: code written, unit tests pass, acceptance criteria met, `pnpm lint && pnpm typecheck && pnpm test` green, README/CHANGELOG updated.
5. TypeScript strict everywhere. No `any` unless commented. Shared logic (normalization, tiers, types) lives in `packages/shared`.
6. Never log raw player input at INFO level in production. Never commit secrets. Use `.env.example`.
7. If the spec is ambiguous or a better option exists, propose it in one short paragraph and wait; do not silently deviate.
8. All UI strings live in `apps/web/src/i18n/` (Arabic first).

## Repo notes

- `packages/shared` and `packages/content` are consumed as TypeScript source (no build step); Next.js transpiles them via `transpilePackages`, the API runs through `tsx`.
- Write invisible/combining Unicode characters (RLM, ZWSP, tashkeel ranges in regexes) as `\uXXXX` escapes, never raw.
- The web app proxies `/api/*` to `API_URL` (Next.js rewrites), so the browser only talks to one origin.
