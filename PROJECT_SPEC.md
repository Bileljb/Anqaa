# PROJECT_SPEC.md — Anqa (عنقاء): a daily rarity game for the Arabic-speaking world

> Name: **Anqa / عنقاء**, the mythical bird that Arabic proverbs use for something almost impossible to find. Domain and social handles are still to be checked (§18). The name lives in config/i18n only, so it can still change.
> Tagline (default): **كلما ندر جوابك، علا طيرانك** ("the rarer your answer, the higher you fly").
> Spec date: 2026-12-07. Owner: Bilel. Audience of this file: Claude Code (and the human owner).
> Phases are ordered by dependency, not by calendar: there are intentionally no time estimates in this file.

---

## 0. How to use this file (instructions for Claude Code)

**Working agreement (copy this block into `CLAUDE.md` if you want it loaded automatically):**

1. Read this whole file once. Then work **one phase at a time**, in order (V0 → V1 → V2 → V3 → V4). Never build features from a later phase early.
2. Before each phase, write a short plan listing the task IDs you will do and wait for the owner's go-ahead on anything marked **DECISION**.
3. Every task has an ID (e.g. `V1.4`). Reference it in commit messages: `V1.4: server-side prompt timer`.
4. A task is done only when: code written, unit tests pass, acceptance criteria met, `pnpm lint && pnpm typecheck && pnpm test` green, README/CHANGELOG updated.
5. TypeScript strict everywhere. No `any` unless commented. Shared logic (normalization, tiers, types) lives in `packages/shared` and is imported by both web and api so they can never disagree.
6. Never log raw player input at INFO level in production. Never commit secrets. Use `.env.example`.
7. If the spec is ambiguous or a better option exists, propose it in one short paragraph and wait; do not silently deviate.
8. Keep UI strings in i18n files from day one (Arabic first, even if only Arabic exists in V0–V3).

**Open decisions that must be answered before V0.1 starts** (defaults in brackets let you proceed if the owner is away): see §18.

---

## 1. Product summary

A free, browser-based **daily game**. Every day all players get the **same 7 short prompts** ("Name a ..."). For each prompt you have a short timer to type **one answer**. The game rewards **rare** answers and gives obvious answers few points. At the end you see your score, how you compare with other players (bell curve + percentile), and a spoiler-free **share string** to post on WhatsApp / X / Telegram / Instagram stories.

The product is for **Arabic speakers** (Arabic-first UI, Arabic prompts, Arabic answer handling). Longer term: dialect modes, French/English UI for the Maghreb and diaspora, multiplayer, themed packs, mobile app wrapper.

**Why this can work (evidence, not promises):** a similar English game (Krillion) reportedly reached ~154M monthly visits within ~4 months of launch according to a third-party estimate (SimilarLabs, Oct 2026; methodology not published). The same game rejects Arabic-script answers, so the Arabic lane is open. Virality itself is luck plus distribution: this spec maximizes the odds (share loop, daily habit, low friction) but guarantees nothing.

### Non-goals (for now)
- No native app before V4. No real-money gambling-like mechanics. No loot boxes. No user-generated public text beyond moderated room/display names (V3).
- **No payments, paywalls or paid unlocks for now.** Monetization is Google AdSense only (see §13).
- No political, religious-text, or sexual content in prompts (see §10).
- Not a Krillion clone: **do not reuse its name, ocean/depth/pufferfish theme, art, copy, or tier names.** Mechanics (daily set, rarity scoring) are fine to share; branding must be original. (This is a product guideline, not legal advice.)

---

## 2. Reference research — what Krillion does (observed 2026-12-07)

Source: played daily dive #145 in a browser, inspected network calls and page text. "Observed" = seen directly. "Inferred" = my reading.

| Area | Observation |
|---|---|
| Core loop | 7 prompts/day, same for everyone, 25 s each, one answer per prompt, one dive per day |
| Prompts | Broad "Name one X" categories, e.g. "Name something that comes in pairs", "Name a brand of headphones or earbuds". The day's 7 prompts are served publicly by `GET /api/today` (answers are not) |
| Scoring | Tiers worth 10 / 15 / 30 / 60 / 85 / 100 points. Final-score bands: 0–150, 151–250, 251–350, 351–449, 450+. Max is 700. Each point sinks you 10 m; 700 = trench |
| Tier flavor | Each answer gets a named tier + one-line flavor text (e.g. "The answer everyone blurts out.") |
| Answer handling | Typos corrected with a **confirm step** ("Sennheizer" → "Sennheiser", "submit again to confirm · or edit"). Aliases merged ("admiralty law" → "Admiralty and maritime law"). Arabic input rejected: "no echo. try again" (English only) |
| API | `GET /api/today`, `POST /api/submit` (returns tier, score, and a **signed receipt** bound to game id, round, playerId, runId, score), `POST /api/today/complete`, `GET /api/answer-popularity?date=`, `POST /api/answer-count`, `GET /api/announcements/current`, `GET /api/unlimited/:n`, party token endpoint |
| Result screen | Score, bell-curve distribution with "YOU" marker, "better than X% of today's players" (the endpoint also returns a sample size and a 20-bin histogram), per-prompt "N other players chose this", dive log, streak/played/avg/best, next-dive countdown, question-suggestion box, 1–5 dive rating |
| Share | Copy-result text: title + day number + score + one emoji per prompt (tier-coded), no spoilers |
| Modes | Daily, Unlimited ("Endless Dive"), Archive, Themed packs (Words, Movies, Sports, Geography; Music "coming soon"), Puffer Party (live multiplayer 2–16 players, rated + quick play + public rooms + join by code) |
| Retention | Streak-based rank titles (5-day … 150-day) |
| Monetization | Mediavine-served ads (plus header-bidding partners), **$5 one-time unlock** (archive + unlimited, removes ads site-wide), packs, merch, Roblox version, Instagram, cross-promo of a sibling game |
| Scale (inferred) | A results endpoint reported a sample of ~1.13M completed dives for "today" about 4 hours after the daily reset |
| Stack | Next.js |
| Weak points | The full per-prompt answer histogram is publicly readable (reveals which answers are rare). Public party-room names are unmoderated and some are offensive |
| Reset time | 05:00 UTC (inferred from `resetsAt`) — mid-morning in the Gulf, a poor fit for MENA habits |

**What we copy:** daily same-for-everyone set, 7 short prompts, rarity tiers with named flavor text, bell-curve result, emoji share string, streak, archive, unlimited, signed receipts, confirm-on-typo. We do **not** copy the paid unlock: archive and unlimited stay free, monetization is AdSense-only for now.
**What we change:** Arabic everything; original theme/name/art; reset aligned to MENA; answer histogram hidden until the player finishes; moderation from day one; WhatsApp-first sharing.

---

## 3. Game rules (canonical for all phases)

### 3.1 Daily run
- **7 prompts**, shown one at a time. Timer per prompt: `PROMPT_SECONDS` (default **30**; Arabic mobile typing is slower than English; tune with data; Krillion uses 25).
- One run per player per daily set. Replays are only possible in Archive/Unlimited and never affect the daily distribution.
- The timer is **server-authoritative** (see §8.7). A late answer scores 0 and is recorded as `timeout`.
- Empty/invalid/unknown answers do not cost the player a prompt unless the timer expires; the UI says "try again" (invalid), «❔ غير معروف» (an answer the game cannot confirm, §8.3.1) or "did you mean …?" (correction). Only confirmed (`VALID`) answers score; a prompt with no accepted answer when the timer ends scores 0 (`timeout`).

### 3.2 Scoring
Each accepted answer gets a **tier** (from its share among all valid answers to that prompt, see §8.5) and **points**:

| Tier id | Arabic name | EN name | Points | Meaning |
|---|---|---|---|---|
| `common` | حمامة | Dove | 10 | The answer everyone blurts out |
| `familiar` | عصفور | Sparrow | 30 | Solid, many others thought of it |
| `rare` | صقر | Falcon | 60 | Genuinely uncommon |
| `gem` | نسر | Eagle | 85 | Very uncommon |
| `legend` | عنقاء | Anqa | 100 | Almost nobody thought of it, and it is valid |

Tier **ids** stay stable in code (`common`…`legend`); the bird names are display names in i18n so the theme can change without touching logic.

Final-score bands (max 700): `0–150` Dove, `151–250` Sparrow, `251–350` Falcon, `351–449` Eagle, `450+` Anqa. Names/thresholds live in `packages/shared/src/tiers.config.ts` and are tunable without code changes elsewhere.

### 3.3 Result screen
Score, band name, bell curve with "you" marker, "better than X% of today's players", per-prompt list (your answer, tier, points, and *only after finishing*: how many others chose it + top 5 answers for that prompt, profanity-filtered), streak/played/average/best, countdown to next set, share buttons, feedback (1–5), question-suggestion box.

### 3.4 Share string (no spoilers)
```
عنقاء #145 🪶
310

🦅🕊️🦅🦅🐦🦅🐦
```
One emoji per prompt coded by tier (config): `common` 🕊️, `familiar` 🐦, `rare` 🦅, `gem` 🦚, `legend` 🔥, timeout ⬛. Add LRM/RLM marks so WhatsApp/Telegram render RTL correctly. Buttons: **WhatsApp first** (`https://wa.me/?text=`), Telegram, X, native Web Share API, Copy. Link has Open Graph image (static in V1, dynamic per score in V2).

### 3.5 Daily boundary
Day boundary = **local midnight in `Asia/Riyadh`** (UTC+3, no DST), i.e. 21:00 UTC. Configurable via `DAY_TZ`. (DECISION: revisit after seeing real traffic by country.) Use the date string `YYYY-MM-DD` in `DAY_TZ` as the daily set key and a monotonically increasing `dayNumber`.

---

## 4. Principles

1. **Zero friction**: playable in the browser in ≤ 2 taps, no signup, no install, loads fast on mid-range Android over 4G.
2. **Server decides truth**: scoring, timer, tiers, receipts are server-side. The client is a display.
3. **Shared code**: normalization, tier math, types in `packages/shared`.
4. **Cheap at rest, safe under a spike**: design as if you may go 100× overnight (see §11).
5. **Arabic is a first-class engineering problem**, not a translation layer (§8.1–8.3).
6. **Content is the treadmill**: 49 prompts/week forever. Build the content pipeline early (§10).
7. **Moderation by default** for anything shown to other players.

---

## 5. Tech stack and repository layout

Owner's stack (kept, with one change for SEO): **React via Next.js (App Router) + Tailwind** · **Node.js/Express/TypeScript** · **PostgreSQL + Prisma** · JWT/HMAC. Additions: **Redis** (counters, rate limits, party state), **Cloudflare** (DNS, CDN, WAF, Turnstile), **Vitest**, **Playwright**, **pnpm workspaces**.

> **DECISION (default: Next.js).** A client-only Vite SPA ships an empty HTML shell, which is weak for SEO (see §19). `apps/web` therefore uses **Next.js (App Router)**: static/ISR/SSR for every indexable page, and a client component for the game itself. It is still React + Tailwind, so your existing skills carry over; Krillion also uses Next.js. If you choose plain Vite instead, accept weak organic search and drop the indexable day pages in §19.

```
/
├─ apps/
│  ├─ web/                 # Next.js (App Router) + React + TS + Tailwind (RTL)
│  │  └─ src/{pages,components,hooks,i18n,lib,styles}
│  └─ api/                 # Express + TS
│     └─ src/{routes,services,jobs,middleware,lib}
│     └─ prisma/{schema.prisma,migrations,seed.ts}
├─ packages/
│  ├─ shared/              # normalize.ts, tiers.ts, scoring.ts, types.ts, i18n keys
│  └─ content/             # prompts seed JSON, aliases seed JSON, banned words
├─ scripts/                # prior generation, calibration, load tests (k6)
├─ .env.example
├─ PROJECT_SPEC.md  CHANGELOG.md  CLAUDE.md
```

Hosting default (change if you prefer): web on Vercel (best Next.js support) or Cloudflare; API on Fly.io / Render / Railway; Postgres on Neon or Supabase; Redis on Upstash; Cloudflare in front of everything. Expect tens of dollars per month at launch (rough; re-check if traffic spikes).

Environment variables (`.env.example`): `DATABASE_URL`, `REDIS_URL`, `RECEIPT_SECRET`, `ADMIN_PASSWORD_HASH`, `DAY_TZ=Asia/Riyadh`, `PROMPT_SECONDS=30`, `PRIOR_WEIGHT=200`, `ANTHROPIC_API_KEY`, `LLM_MODEL_VALIDITY` (small/fast model, e.g. `claude-haiku-5-5`), `LLM_MODEL_DRAFT` (stronger model, e.g. `claude-sonnet-5-5`; verify current model names in the docs), `TURNSTILE_SECRET`, `PUBLIC_BASE_URL`, `SENTRY_DSN`, `ANALYTICS_ID`.

---

## 6. Data model (Prisma sketch)

```prisma
enum PromptStatus { DRAFT APPROVED SCHEDULED USED RETIRED }
enum Validity { VALID INVALID UNCERTAIN }
enum ValiditySource { CLOSED_LIST ENTITY OPEN }   // see §8.3.1
enum AnswerSource { SEED WIKIDATA LLM ADMIN SYSTEM } // who set a validity verdict; SYSTEM = no source confirmed it (rules defaulted to UNCERTAIN; owner decision 2026-12-08)
enum RunMode { DAILY ARCHIVE UNLIMITED PACK PARTY }

model Prompt {
  id          String   @id @default(cuid())
  textAr      String
  textFr      String?
  textEn      String?
  category    String                      // e.g. "geography", "food", "football"
  tags        String[]                    // e.g. ["ramadan","gulf"]
  countryTags String[]                    // ISO codes the prompt resonates with: ["EG","SA","TN"]
  difficulty  Int      @default(2)        // 1 broad/easy .. 3 narrow/hard
  letterRule  String?                     // optional: initial letter constraint, e.g. "م"
  validitySource ValiditySource?          // where VALID comes from (§8.3.1); required before APPROVED (§10.3)
  entityQuery Json?                       // ENTITY only: Wikidata constraints (occupation, min sitelinks)
  status      PromptStatus @default(DRAFT)
  createdAt   DateTime @default(now())
  dailySlots  DailySetPrompt[]
  answers     CanonicalAnswer[]
}

model DailySet {
  id        String @id @default(cuid())
  date      String @unique                // YYYY-MM-DD in DAY_TZ
  dayNumber Int    @unique
  prompts   DailySetPrompt[]
}

model DailySetPrompt {
  dailySetId String
  position   Int                           // 1..7
  promptId   String
  dailySet   DailySet @relation(fields: [dailySetId], references: [id])
  prompt     Prompt   @relation(fields: [promptId], references: [id])
  @@id([dailySetId, position])
}

// Per-prompt answers: the reference list (CLOSED_LIST) and every accepted answer.
// VALID answers only; INVALID and UNCERTAIN verdicts live in RejectedAnswer (§8.3.1).
model CanonicalAnswer {
  id         String   @id @default(cuid())
  promptId   String
  display    String                        // shown to players (nice form)
  matchKey   String                        // normalized key (see §8.1)
  validity   Validity @default(VALID)      // VALID only (kept for audit/demotion)
  source     AnswerSource                  // who set `validity`
  checkedAt  DateTime?                     // when `validity` was last decided (LLM cache age)
  priorShare Float?                        // estimated share, for cold start (§8.4)
  sitelinks  Int?                          // WIKIDATA only: Wikipedia sitelinks of the item; sets priorShare (§8.4)
  embedding  Unsupported("vector(384)")?   // pgvector, V2+
  createdAt  DateTime @default(now())
  prompt     Prompt   @relation(fields: [promptId], references: [id])
  aliases    AnswerAlias[]
  @@unique([promptId, matchKey])
}

model AnswerAlias {
  id          String @id @default(cuid())
  promptId    String?                      // null = global alias
  aliasKey    String
  canonicalId String
  canonical   CanonicalAnswer @relation(fields: [canonicalId], references: [id])
  @@unique([promptId, aliasKey])
}

// Review queue (§8.3.1) and INVALID-verdict cache. Kept apart so garbage never becomes a CanonicalAnswer.
model RejectedAnswer {
  promptId  String
  key       String                         // normalized key (§8.1)
  verdict   Validity                       // INVALID or UNCERTAIN
  source    AnswerSource
  count     Int      @default(1)
  firstSeen DateTime @default(now())
  checkedAt DateTime?
  @@id([promptId, key])
}

// Durable counts, flushed from Redis. Daily counts are frozen per (dailySet, position).
model AnswerCount {
  dailySetId  String
  position    Int
  canonicalId String
  count       Int
  @@id([dailySetId, position, canonicalId])
}

model Player {
  id        String @id @default(uuid())    // anonymous device id (cookie + localStorage)
  userId    String?                        // set when account exists (V2)
  country   String?                        // from CDN header, coarse only
  createdAt DateTime @default(now())
  runs      Run[]
}

model Run {
  id         String   @id @default(uuid())
  playerId   String
  mode       RunMode
  dailySetId String?
  startedAt  DateTime @default(now())
  finishedAt DateTime?
  score      Int      @default(0)
  answers    RunAnswer[]
  player     Player   @relation(fields: [playerId], references: [id])
  @@unique([playerId, dailySetId, mode])   // one daily run per player
}

model RunAnswer {
  runId       String
  position    Int
  rawInput    String
  canonicalId String?
  tier        String?                       // tier id or "timeout"/"invalid"
  points      Int      @default(0)
  shownAt     DateTime                      // server time when prompt was served
  submittedAt DateTime?
  run         Run      @relation(fields: [runId], references: [id])
  @@id([runId, position])
}

model Suggestion { id String @id @default(cuid()) text String playerId String? createdAt DateTime @default(now()) status String @default("new") }
model Feedback   { id String @id @default(cuid()) rating Int dailySetId String? createdAt DateTime @default(now()) }
```

V2+ adds: `User`, `Pack`, `PackPrompt`, `LeaderboardEntry`; V3 adds: `PartyRoom`, `PartyMatch`, `Rating`, `ModerationLog`. There are no payment or entitlement tables: monetization is AdSense-only for now (§13).

---

## 7. API contract (v1)

All JSON. Base `/api`. Rate-limited. `Cache-Control` noted where relevant.

| Method + path | Purpose | Notes |
|---|---|---|
| `GET /today` | Today's `{date, dayNumber, resetsAt, promptSeconds}` (+ prompt texts) | Cached at CDN ~30–60 s; never includes answers |
| `POST /run/start` | `{mode, dailySetId?}` → `{runId, receiptKey}` | Creates/returns the run; refuses a 2nd daily run |
| `POST /run/:id/prompt/:n/show` | Marks server-side `shownAt` → `{text, deadline}` | Timer source of truth |
| `POST /run/:id/answer` | `{n, input, confirmCorrection?}` → `{accepted:false, correction?:{display}}` or `{accepted:true, display, tier, points, flavor, receipt}` | Enforces deadline + grace (3 s); signs receipt |
| `POST /run/:id/finish` | → `{score, band, percentile, histogram[20], sample, perPrompt:[{display, tier, points, othersCount}], top5ByPrompt}` | Top-5 and "others chose" only available after finish |
| `GET /stats/today` | Aggregated histogram + sample | Cached 60 s. **No per-answer histogram here** |
| `GET /archive` / `GET /archive/:date` | List / fetch past sets | Archive plays never mutate daily counts. Top answers per prompt are returned **only after that set's day has ended** (used by the indexable day pages, §19) |
| `GET /unlimited/:n` | Deterministic 7-prompt set from the bank | |
| `POST /suggest` · `POST /feedback` | Player submissions | Turnstile + rate limit |
| Admin (behind auth) | `/admin/prompts`, `/admin/schedule`, `/admin/aliases`, `/admin/moderation`, `/admin/stats` | V1: CLI scripts; V2: dashboard |

**Receipt**: HMAC-SHA256 (or JWT HS256) over `{v, scope, dayNumber, round, playerId, runId, score, issuedAt}` using `RECEIPT_SECRET`. Used to verify shared scores and leaderboard entries. Do not put anything personal in it.

---

## 8. Core algorithms

### 8.1 Arabic normalization (`packages/shared/src/normalize.ts`)
Produce a `matchKey` from raw input (the *display* form is kept separately):

1. Trim; collapse whitespace; Unicode **NFKC**.
2. Strip tatweel `ـ` and diacritics/tashkeel (U+064B–U+065F, U+0670).
3. Letter folding: `أ إ آ ٱ → ا` · `ى → ي` · `ة → ه` · `ؤ → و` · `ئ → ي` · Persian/Urdu `ک → ك`, `ی → ي`, `ہ/ھ → ه`.
4. Digits: Arabic-Indic `٠–٩` and Persian `۰–۹` → `0–9`.
5. Lowercase Latin; strip punctuation/emoji; remove zero-width chars.
6. Strip a leading definite article `ال` **for the key only** when the remainder has ≥ 3 letters and the word is not in `ARTICLE_EXCEPTIONS` (e.g. الله). Display keeps it.
7. Length limits: 1–64 chars; reject if > 8 words.

Latin-script answers (brands like Samsung/سامسونج) are accepted: merge cross-script via alias table and embeddings (§8.3). Arabizi (`3asir`) is V4.

### 8.2 Canonicalization pipeline (per submitted answer, per prompt)
1. `matchKey` exact match against `CanonicalAnswer(promptId, matchKey)` → done.
2. Alias lookup (prompt-specific, then global) → canonical.
3. **Fuzzy**: follow the strict fuzzy rules in §8.3.1 (the single source of truth for distances, length limits and ambiguity). When they yield a candidate and `confirmCorrection` is not set → return `{accepted:false, correction}`; the client shows "هل تقصد X؟ اضغط Enter للتأكيد أو عدّل". The timer keeps running. If it runs out while the suggestion is showing and the player has not edited the input, the client confirms it within the grace period and the reveal says so («انتهى الوقت، فاعتمدنا الاقتراح»); an edited input times out as usual. (Owner decision, 2026-12-17.)
4. **Semantic** (V2): embedding cosine ≥ τ (start 0.88, tune) against existing canonicals of the same prompt → propose alias for admin review; auto-merge only above a high threshold (0.95).
5. Otherwise resolve validity (§8.3.1). Only a `VALID` verdict creates a `CanonicalAnswer`; anything else is rejected and logged in `RejectedAnswer`.
6. If `letterRule` exists, require the first letter of the key to match (after folding).

### 8.3 Validity check (is this a valid answer for the prompt?)
- Sources, resolution order, fuzzy rules and the review queue are defined in §8.3.1; this section covers the LLM validator only.
- Cache per `(promptId, matchKey)`: `VALID` verdicts on `CanonicalAnswer` (`validity`, `source`, `checkedAt`), `INVALID`/`UNCERTAIN` verdicts on `RejectedAnswer` (§6). On a cache miss call a small LLM with a strict JSON schema: `{verdict: "VALID"|"INVALID"|"UNCERTAIN", canonical?: string, reason?: string}`, where `canonical` is the display form the model maps the answer to, if any.
- Sync with a 1.5 s timeout for the first-ever sighting; otherwise treat as `UNCERTAIN` (rejected for now) and resolve async, so a later player can get the `VALID` verdict.
- `INVALID` → rejected: respond "غير صالح، حاول مرة أخرى". `UNCERTAIN` → rejected: respond «❔ غير معروف: لم نتعرّف على هذا الجواب، جرّب غيره.» Both cost no points and the timer continues. Only `VALID` is accepted and scored (§8.5).
- Cost control: global daily budget cap, per-IP/per-player rate limit, fall back to `UNCERTAIN` when the API is down or over budget, log all LLM decisions for audit.
- `CLOSED_LIST` and `ENTITY` prompts check their reference source before the LLM (§8.3.1).

#### 8.3.1 Validity sources
**Principle:** the game never decides what is real by itself. Every prompt declares a validity source type (`Prompt.validitySource`, §6), and an answer is `VALID` only if that source confirms it. A typed name like "Bilel" for "a celebrity starting with B" is never `VALID` unless a source confirms it.

**Source types:**

| Type | Used for | How validity is decided |
|---|---|---|
| `CLOSED_LIST` | Closed sets: Arab cities, football clubs, fruits, car brands | Reference list built offline from Wikidata/Wikipedia, using Arabic labels (`ar`) plus aliases (`skos:altLabel`). Stored as `CanonicalAnswer` rows per prompt (`validity` `VALID`, `source` `WIKIDATA` or `SEED`), aliases as `AnswerAlias` |
| `ENTITY` | People, places, brands: celebrity, athlete, singer, actor | Check against Wikidata using the prompt's `entityQuery`: the item is an instance of human (Q5) with an occupation matching the prompt; it has at least N Wikipedia sitelinks (notability threshold, configurable, default 5); and it has an Arabic or Latin label that starts with the required letter (letter rule applied on the normalized form, §8.1) |
| `OPEN` | Free-association prompts with no reference source | Cached LLM check plus a dictionary check |

**Resolution order** for each submitted answer, after §8.1 normalization:
1. Exact match against the prompt's `VALID` `CanonicalAnswer` rows or `AnswerAlias` → `VALID` with a canonical id.
2. Cached verdict lookup on `(promptId, matchKey)` in `RejectedAnswer` (`INVALID` or `UNCERTAIN` → rejected).
3. Fuzzy match, using the strict rules below.
4. Cache miss: call the LLM validator (§8.3), only if the daily budget cap allows. It returns `VALID`, `INVALID` or `UNCERTAIN` as structured JSON; the verdict is cached (`VALID` → `CanonicalAnswer` with `source` `LLM` and `checkedAt`; `INVALID`/`UNCERTAIN` → `RejectedAnswer`).
5. Budget exhausted or LLM failure → `UNCERTAIN`, which is rejected as unknown.

Outcome: anything the game cannot confirm as `VALID` is rejected, even if it is a real word or name: `INVALID` → «غير صالح», `UNCERTAIN` → «❔ غير معروف». No points are given or lost and the player may try again until the timer ends (then `timeout`, 0). Only `VALID` answers are accepted and scored by share (§8.5).

Never block the player's request on a slow LLM call: use a timeout and fall back to `UNCERTAIN`.

**Strict fuzzy rules:**
- No auto-correct when the normalized length is ≤ 3. Length 4–6 allows distance 1; length ≥ 7 allows distance 2.
- A fuzzy match always shows a "Did you mean X?" confirm step. Never silently substitute: the only unconfirmed acceptance is the time-up rule in §8.2 step 3 (shown suggestion, unedited input, announced on the reveal).
- Never fuzzy-match across prompts, and never to an answer that already has more than 1% share unless the player confirms.
- Reject an answer that fuzzy-matches more than one canonical entry (ambiguous).
- These rules are a deliberate guard against Krillion's autocorrect exploit, where made-up words get "corrected" into real answers.

**Review queue:** log every `INVALID`/`UNCERTAIN` answer with a count in `RejectedAnswer(promptId, key, verdict, source, count, firstSeen, checkedAt)` (§6). An admin view sorted by count lets frequent valid-but-missing answers (regional spellings, dialect words) be promoted to `VALID` `CanonicalAnswer` rows (`source` `ADMIN`) or to `AnswerAlias`. Valid answers will be missing at the start; this queue is how coverage improves.

### 8.4 Cold start: LLM prior
Before a set goes live, a script asks the drafting model for the 100 most likely answers per prompt with estimated percentage shares (Arabic + Latin spellings). Store as `priorShare` on `CanonicalAnswer`. Honest limitation: this is an estimate, not data; it only needs to be good enough for the first few hundred players. (Owner decision 2026-12-08: while V1 has no LLM, `generate-prior.ts` is a CSV export/check/import of hand-estimated priors; the LLM drafting step is added when the LLM is enabled.)

Answers that do not come from the prior list get a prior from their source instead of the unseen epsilon (owner decision 2026-12-16):

- **Wikidata imports** (§8.3.1): from the item's Wikipedia sitelink count, stored as `CanonicalAnswer.sitelinks`: ≥ 60 → 0.01, 30–59 → 0.008, 15–29 → 0.003, 5–14 → 0.001, < 5 → 0.0002. A famous city is not scored like a village. These priors are then scaled down per prompt so that all its priors (seed, long tail, review accepts included) sum to at most 1, never below the 0.0002 floor or above the 0.01 cap (owner request 2026-12-16; `arab-city` has ~250 imported cities). The scaling reruns after every import, prune, seed and review accept, and with `priors scale`; it overwrites a hand edit of a Wikidata prior. A query rerun with `--prune` deletes Wikidata answers the query no longer names (never one a player gave).
- **Review-queue accepts** (`source` `ADMIN`): 0.001 by default, editable per accept (`--prior`).
- **Long tail** (`packages/content/src/long-tail.ts`): at least 10 hand-written uncommon answers per seeded prompt, priors 0.0003–0.005, so rare answers score as rare rather than missing; the 2–3 most obscure per prompt have 0.0002, below the legend threshold, so legend is reachable on day one. These are estimates, to be refit from real counts. Prompts whose list is already complete (`african-country`, `landlocked`) are exempt.

### 8.5 Rarity → tier
After accepting an answer, score it against the counts **as they were before this answer**, then count it:

```
share = (count(answer) + PRIOR_WEIGHT * priorShare(answer)) / (total + PRIOR_WEIGHT)
```
where `count` and `total` exclude the player's own answer, so the first player on an answer gets exactly its `priorShare` (and an empty prompt can award `legend`). The stored count and total still include every accepted answer. The increment is one atomic step that returns the counts after it; the server subtracts this answer from those, so two racing answers each see a distinct "before" and nothing is counted twice.
`priorShare` defaults to a small epsilon (0.00001) only for answers with no prior from any source (§8.4). Default thresholds (tunable in config, calibrate after V1 data with `scripts/calibrate.ts` so final scores form a bell curve centered ~250–300):

| Tier | Condition |
|---|---|
| `common` | share ≥ 4% |
| `familiar` | 1% ≤ share < 4% |
| `rare` | 0.25% ≤ share < 1% |
| `gem` | 0.03% ≤ share < 0.25% and validity `VALID` |
| `legend` | share < 0.03% and validity `VALID` |

Only `VALID` answers are accepted and scored. `INVALID` and `UNCERTAIN` answers are rejected before scoring (§8.3.1) and never get a tier, however many players give them. A prompt with no accepted answer scores 0 (`timeout`).

Scoring is **live** (against current counts). Archive/Unlimited plays are scored against the *final frozen* daily distribution and never change it.

### 8.6 Counters at scale
Redis: `cnt:{dailySetId}:{pos}` HASH `canonicalId → count`, `tot:{dailySetId}:{pos}` integer. `HINCRBY`/`INCR` per accepted answer. A job flushes to `AnswerCount` every 60 s and at set rollover. Histogram and percentile are computed from per-run final scores bucketed into 20 bins (`hist:{dailySetId}`), cached 60 s.

### 8.7 Timer and anti-cheat
- `POST /prompt/:n/show` stores `shownAt` (server clock). Answer accepted if `now - shownAt ≤ PROMPT_SECONDS + 3 s`.
- One daily run per player (cookie + localStorage id; accounts in V2); Cloudflare Turnstile on `run/start`; per-IP and per-player rate limits; reject non-human cadence (answers < 400 ms after show).
- The per-answer histogram is **never public while the day is live**. After a player finishes they see only their own answers' counts + top 5 (profanity-filtered). Once the day has ended, the frozen top answers may be published on indexable day pages (§19).
- Signed receipts for any score that is shared or ranked.

### 8.8 Share card (V1 text, V2 image)
V1: text string (§3.4) + static OG image. V2: dynamic OG image per score (Satori or canvas) with Arabic font, tier name and the emoji row; cache on CDN.

---

## 9. Frontend / UX spec

- **RTL first**: `<html lang="ar" dir="rtl">`, Tailwind logical utilities (`ms-*`, `me-*`, `ps-*`, `pe-*`, `text-start`). Never use `left/right` for layout.
- **Theme**: sky and birds. The tier reveal shows the matching bird; the results screen shows the bird at the altitude your score reached; the Anqa tier gets the most special animation. All art original (no copied phoenix/mythology artwork from other games or brands).
- **Fonts**: Arabic-capable web fonts (e.g. Cairo, Tajawal, IBM Plex Sans Arabic, Noto Naskh Arabic); subset and `font-display: swap`. Optional toggle for Arabic-Indic digits.
- **Input**: `dir="auto"`, `enterkeyhint="send"`, handle IME composition (`compositionstart/end`) so Enter during composition does not submit. Max 64 chars.
- **Screens**: Home (title, how-to-play modal, Start, links) · Play (prompt, circular timer, input, tier reveal interstitial with flavor text, "next") · Results (§3.3) · Archive · Unlimited · Packs · Settings (language, sound, reduced motion, digits) · Privacy/Terms.
- **Game feel**: short tier-reveal animation (< 900 ms), haptics on mobile where supported, sound off by default with a visible toggle. Respect `prefers-reduced-motion`.
- **Performance budget**: initial JS ≤ 200 KB gzip, LCP ≤ 2.5 s on mid-range Android over 4G, CLS ≈ 0 (reserve ad-slot height from V2).
- **Accessibility**: WCAG AA contrast, keyboard play, ARIA labels in Arabic, timer announced politely (not every second).
- **Mobile first**: design at 360 px width; desktop is a centered column.
- **PWA (V2)**: manifest, icons, offline shell, install prompt after a completed run.

### 9.1 Sky zones (V1.A)

The bird climbs 10 m per point to at most 7000 m. The sky is split into four zones; the scene is derived **only** from altitude, and palette, cloud density and star density interpolate smoothly across zone borders (no hard cuts).

| id | Arabic name | Altitude | Sky |
|---|---|---|---|
| `clouds` | السحب | 0–1499 m | dusk purple-to-orange gradient, many pixel clouds, no stars |
| `heights` | الأعالي | 1500–3499 m | deep indigo, thin clouds, first stars |
| `stars` | النجوم | 3500–5499 m | near-black navy, dense twinkling stars, a rare shooting star, almost no clouds |
| `throne` | عرش العنقاء | 5500–7000 m | darkest sky, a faint gold-and-teal pixel-band aurora, slow ember particles |

- `zoneForAltitude(m)` (pure, unit-tested at 0, 1499, 1500, 3499, 3500, 5499, 5500, 7000) returns the stable id, the Arabic name and the progress (0–1) inside the zone.
- The altitude ruler labels each zone. Crossing into a higher zone on an answer shows a 1.5 s non-blocking banner («دخلت النجوم»), only the highest zone when several are crossed at once, and none with reduced motion.
- Reveal moments: the Anqa tier plays a 1.2 s canvas sequence (clouds part from the centre, stars brighten, a gold pixel shimmer column rises behind the sprite); the gem tier gets a brief star twinkle; reduced motion shows a static brighter sky instead.
- Results show the highest zone reached («وصلت إلى النجوم»); the share text adds the zone name and altitude.
- Constraints: pixel style only with the existing palette tokens plus the zone palettes (no clip-art); WCAG AA text contrast over every zone; first-load JS within the §9 budget; the canvas loop pauses when the tab is hidden and caps its frame rate on low-end devices.
- Reusable scene: the sky is a standalone component with props `altitude` (the local player's), optional `othersAltitudes` (up to 4, each with a colour and a bird sprite id) and `reducedMotion`. It never reads solo-run state; background and zone come only from the local altitude. Special moments are events (`play('zone-crossing', zoneId)`, `play('legend')`, `play('gem')`) that solo calls now and party rounds call later.

### 9.2 Party rooms

Private rooms for 2–5 friends or family, playing live rounds (owner request 2026-12-17; built early, on the owner's go-ahead, before the V1 gate). This format differs from the V3.1 "hot potato" mode (2–16 players, last alive wins); the owner decides whether it replaces or joins V3.1.

#### Rules (as built)
- **Rooms:** private only, no public list, no matchmaking, no chat. The host picks 2–5 players (enforced on the server) and gets a 6-character code without look-alikes (no 0/O/1/I/L), a `/party/CODE` link and a WhatsApp invite. No accounts: the anonymous player id plus a nickname (2–16 letters, digits, spaces, `_`, `-`; banned-words filter; unique in the room). Joining is refused when the room is full, started or expired, each with its own message. Reloading or a second tab rejoins.
- **Lobby:** players shown live with seat colours; only the host can start, with at least 2 present players. A leaving host passes the role to the next player who joined.
- **Game:** 7 rounds (fewer if the pool is smaller), prompts drawn at random from prompts the daily game already used, topped up with APPROVED ones while fewer than 7 were used; never today's or a future set's prompts, no repeats in a room, a rematch avoids prompts already played there. The server owns the clock: 30 s per round (+3 s grace), closed early once every present player has answered. A player is away after 10 s without a request; rounds no longer wait for them.
- **Scoring:** the solo validity gate and confirm-on-typo flow (§8.2–8.3.1), tiers from the answer's prior blended with its all-time daily counts. **Party answers are never counted**, so friends typing the same answer cannot move the daily distributions.
- **Reveal:** 8 s with every player's answer, tier and points; the round winner is the highest scorer (shared on ties; nobody when everyone is level). During a round others only see who has answered.
- **End:** podium, totals, highest zone per player, WhatsApp result share («فزت في غرفة عنقاء · النجوم · 4500م»), and a host rematch that keeps the room and players with new prompts.

#### Networking and limits (as built)
- Room state in the API process memory, advanced on each request (no timers, no Redis commands). **One API instance** while rooms live in memory; a restart closes open rooms. Moving to Redis is the step before running several instances.
- Clients poll the room once a second (`GET /api/party/:code`); actions are POSTs (create, join, start, answer, rematch, leave). Polling was chosen over SSE because it works the same behind the Next.js rewrite, tunnels and any host.
- Turnstile on room creation, per-IP and per-player rate limits, at most 3 open rooms per IP and 2000 per process, rooms deleted 2 h after their last activity. No ads on party screens.

#### Visual design
- **Lobby:** clouds-zone backdrop; the players' birds shown together in the scene; room code and share button clearly legible on a solid panel (no text over clouds).
- **Live round:** the same scene as solo. The ruler shows small coloured markers for the other players' altitudes, so the round feels like a climb race; the background follows the local player's altitude.
- **Round reveal:** everyone's answer, tier sprite and points at once, with the round winner marked.
- **Podium:** throne-zone backdrop; first place on the highest perch.
- Works at 360 px with 5 players and stays WCAG AA over every zone.
- Built on the reusable sky scene and events of §9.1 (V1.A).

---

## 10. Content: prompts and pipeline

### 10.1 What makes a good prompt
- Large answer space with no single dominant answer; ideally the top answer is < 15% of responses.
- Unambiguous validity ("Name a city in Egypt" yes; "Name something beautiful" no).
- Culturally broad across MENA, with some country-flavored prompts tagged via `countryTags`.
- Mix per day (target): 2 easy/broad (difficulty 1), 3 medium (2), 2 narrow (3). Never the same `category` twice in one day.
- Arabic letter-constraint prompts are a good native differentiator ("Name an animal that starts with ج") but need `letterRule` validation.

### 10.2 Hard content rules
- **No** politics, border/territory disputes, sectarian topics, sexual content, religious-text content (do not use Quranic verses as game material), gambling, or anything likely to violate Gulf content laws.
- Reviewed by a **native Arabic speaker** before approval (spelling, dialect neutrality, grammar).
- Prompts use Modern Standard Arabic; **answers may be in any dialect**.

### 10.3 Pipeline
1. **Bank**: `Prompt` table with status `DRAFT → APPROVED → SCHEDULED → USED → RETIRED`.
2. **Draft generation**: script calls the drafting model with category + rules, returns 50 candidate prompts as JSON; owner reviews in the admin UI or a CSV.
3. **Suggestions**: players' `Suggestion` entries land in a review queue.
4. **Scheduling**: `scripts/schedule.ts` fills the next 14 days respecting §10.1 mix; fails loudly if fewer than 14 days are scheduled.
5. **Pre-flight**: generate priors (§8.4) and seed aliases for each scheduled prompt.
6. **Special calendar**: Ramadan, Eid, football tournaments, national days (respect §10.2).
7. **Validity source** (§8.3.1): for each prompt, the content script must set `validitySource` and generate its reference list as `VALID` `CanonicalAnswer` rows (`CLOSED_LIST`) or its `entityQuery` (`ENTITY`).
8. **Approval gate**: "ready" means status `APPROVED`; only `APPROVED` prompts can be scheduled. A prompt cannot move to `APPROVED` if its `validitySource` is not set, or, for `CLOSED_LIST`, if its list has fewer than 30 entries. (Owner decision 2026-12-08: until V1.C content lands, the admin CLI has dev-only overrides `approve --allow-short-list` and `schedule --allow-partial`, refused with `NODE_ENV=production`.)

### 10.4 Sample prompts (Arabic; for seeding — have a native speaker review)
اذكر مدينة عربية · اذكر نادي كرة قدم عربيًا · اذكر مسلسلًا رمضانيًا · اذكر أكلة شعبية · اذكر شيئًا يأتي في زوجين · اذكر علامة تجارية للهواتف · اذكر تطبيقًا تستخدمه يوميًا · اذكر اسم حيوان يبدأ بحرف الجيم · اذكر عاصمة في آسيا · اذكر شيئًا تجده في المطبخ · اذكر مشروبًا ساخنًا · اذكر لاعب كرة قدم عربيًا

---

## 11. Infrastructure, scale, observability

- **Spike plan**: Krillion-class traffic is ~1M dives/day. Assume you may need 100× your launch capacity within days. Static assets and `GET /today` behind CDN; answers endpoint stateless; Redis for counters; Postgres only for durable writes (batched).
- **Targets**: `POST /answer` p95 < 250 ms at 500 req/s (V2 load test); `GET /today` served from edge.
- **Rate limits**: per IP and per player; stricter on `run/start`, `suggest`, LLM-backed paths.
- **Observability**: Sentry (errors), structured logs, uptime ping, dashboards for: runs started/completed, completion rate, p95 latency, LLM calls/cost/day, validity-uncertain rate, correction-confirm rate.
- **Backups**: daily Postgres backup; restore tested once before V2.
- **Analytics**: privacy-friendly (Plausible/Umami) or GA4 with consent. Events: `visit`, `run_start`, `prompt_answered{tier}`, `run_finish{score}`, `share_click{channel}`, `archive_open`, `unlimited_start`, `install_pwa`.

---

## 12. Security, privacy, moderation, legal

- Validate and length-limit all input; parameterized queries (Prisma); strict CORS; secure + SameSite cookies; HSTS; CSP; secrets only in env.
- **Data minimization**: anonymous player id, coarse country only (from CDN header), no precise IP stored beyond rate-limit windows.
- **Consent/privacy**: cookie/consent notice where required (EU diaspora), privacy policy and terms before V1 public launch. Check local data-protection rules for your hosting/users (e.g. Tunisia's INPDP, GDPR, Saudi PDPL).
- **Moderation**: banned-words list in Arabic + Latin + common obfuscations (kashida, spaced letters); filter anything displayed to other players (top-5 answers, party room/display names in V3); report button; admin moderation queue.
- **Ads safety (AdSense)**: use AdSense blocking controls to block sensitive categories such as forex/binary options/trading and gambling (a trading-broker ad in Arabic was served on Krillion while testing). Never place ads where they could be tapped by accident (near answer, submit or share buttons) and never during timed play; AdSense policy is strict about accidental clicks. Publish a privacy policy and `ads.txt`, and use a Google-certified consent platform for EEA/UK users. Re-check current AdSense program policies before launch.

---

## 13. Monetization

**Current decision: Google AdSense display ads only. No payments, paywalls, paid packs or paid unlocks for now.**

| Item | Spec |
|---|---|
| Network | Google AdSense |
| Rollout | Prepare eligibility in V1 (About, Contact, Privacy, Terms pages, original how-to-play content, `ads.txt` placeholder). Apply once V1 is public. Integrate ads in V2 |
| Placement | Results, archive and pack pages, and between runs. **Never** during timed play, never near answer/submit/share buttons (accidental-click policy). Reserve slot heights so layout shift stays ≈ 0 |
| Consent | Consent notice; Google-certified consent platform for EEA/UK users; honor non-personalized ads where required |
| Category blocking | Block forex/binary options/trading, gambling, adult and other sensitive categories in AdSense blocking controls; review ad reports regularly |
| Performance | Load ads asynchronously after first interaction; measure Lighthouse with ads on, not only without |
| Measurement | Ad RPM by country, impressions per session; A/B slot positions and watch their effect on completion rate and retention |
| Ad-free surfaces | Landing hero, timed prompts, party rooms |

Revenue mix reality check (one Gulf game developer's interview, PocketGamer.biz): Saudi ≈ 25% of ad impressions but > 60% of revenue; Egypt ≈ 16% of impressions but < 6% of revenue. Egypt gives reach, the Gulf gives money. Content and ad layout should reflect that.

**Deferred (not in scope now; do not build or design for them yet):** paid one-time unlock, paid themed packs, restore-purchase, merch, sponsorships, licensing/white-label. If reconsidered later, reopen this section and re-check payment-provider availability first.

---

## 14. Roadmap

Phases are ordered by dependency. This file deliberately contains **no time or hour estimates**. Each phase ends with a gate: do not start the next phase until the gate is met or the owner overrides it.

### Phase V0 — Prototype
**Goal:** a playable Arabic loop for the owner and a few friends. Throwaway data, no accounts.

| ID | Task |
|---|---|
| V0.1 | Monorepo setup (pnpm, TS strict, ESLint/Prettier, Vitest, CI lint+test) |
| V0.2 | `packages/shared`: `normalize.ts` + fixtures-driven tests (§15) |
| V0.3 | `tiers.ts` + `scoring.ts` pure functions + tests |
| V0.4 | API: in-memory counts, 7 hard-coded prompts, `/today`, `/answer`, `/finish` (no DB) |
| V0.5 | Web: RTL play flow (prompt, timer, input, tier reveal), results screen (score + band) |
| V0.6 | Deploy web + API (any free tier); share link |
| V0.7 | Playtest with a handful of people, collect notes |

**Acceptance:** ~10 people complete a run on their phones; normalization tests green; tier names/points match §3.2.
**Out of scope:** database, accounts, streaks, share image, ads.
**Gate to V1:** playtesters understand the rules without explanation and finish a run.

### Phase V1 — Public MVP
**Goal:** a public daily game that survives a traffic spike and produces shareable results.

| ID | Task |
|---|---|
| V1.1 | Postgres + Prisma schema (§6) + migrations + seed |
| V1.2 | Daily sets: `schedule.ts` + admin CLI (add/approve/schedule prompts, 14-day look-ahead) |
| V1.3 | Run API: start/show/answer/finish, **server-side timer**, one-run-per-player, signed receipts |
| V1.4 | Redis counters + flush job + live tier scoring with prior blending (§8.4–8.6) + `generate-prior.ts` |
| V1.5 | Result screen: bell curve + percentile, per-prompt list, post-finish "others chose this"/top-5, WhatsApp/X/Telegram/copy share, static OG image |
| V1.6 | Streak/played/avg/best (localStorage) + next-set countdown |
| V1.7 | Protection and caching: Cloudflare, Turnstile on start, rate limits, cache headers on `/today` (owner decision 2026-12-09, no budget: no custom domain yet, so the Cloudflare zone/WAF waits for one; Turnstile, in-process rate limits and CDN cache headers ship now) |
| V1.8 | Analytics events, privacy page, cookie/consent notice, Sentry |
| V1.9 | AdSense eligibility prep: About, Contact, Terms pages, original how-to-play content, `ads.txt` placeholder (no ads yet) |
| V1.10 | SEO foundations (§19): server-rendered/static pages for Home, How to play, About, Contact, Privacy, Terms; `lang`/`dir`, unique titles and descriptions, canonical URLs, Open Graph, `robots.txt`, `sitemap.xml`, Search Console verification |
| V1.11 | **Validity pipeline** (§8.3, §8.3.1): `Prompt.validitySource`/`entityQuery`, `CanonicalAnswer.source`/`checkedAt` and the `RejectedAnswer` table (§6); resolution order; strict fuzzy rules; Wikidata import script for `CLOSED_LIST`; LLM validator with verdict cache, daily budget cap, timeout and `UNCERTAIN` fallback (**deferred** by owner decision 2026-12-08: V1 ships without the LLM step, so a cache miss goes straight to `UNCERTAIN`, rejected as unknown); non-`VALID` answers rejected as unknown (§8.3.1, §8.5); admin review queue |
| V1.C | **Content**: 60 reviewed prompts + priors + seed aliases |
| V1.A | **Sky identity** (§9.1), owner request 2026-12-17; sizes S ≈ ½ day, M ≈ 1 day |
| V1.A1 | (M) Altitude zones: `zoneForAltitude`, zone palettes interpolated by altitude, star/cloud density, shooting star, aurora, embers, zone labels on the ruler |
| V1.A2 | (S) Zone-crossing banner (1.5 s, non-blocking, highest zone only, none with reduced motion) |
| V1.A3 | (M) Anqa reveal sequence (1.2 s: clouds part, stars brighten, gold shimmer column); gem star twinkle; static brighter state with reduced motion |
| V1.A4 | (S) Highest zone on the results screen and in the share text |

**Acceptance:** 14 days of sets scheduled ahead; two concurrent test runs behave correctly; an `answer` replayed after the deadline is rejected; the share string renders correctly in WhatsApp (RTL); load test of 100 req/s on `/today` and 50 req/s on `/answer` passes; privacy page live; indexable pages return full HTML without running JavaScript; Lighthouse SEO score ≥ 90; sitemap submitted in Search Console; for each of 3 test prompts, a real answer is `VALID`, a made-up word is rejected (`INVALID` or `UNCERTAIN`, never scored), and a typo within the fuzzy limits asks for confirmation (V1.11).
**Gate to V2 (initial targets, not benchmarks):** ≥ 200 daily completions on 7 consecutive days, completion rate ≥ 70% of starts, share-click rate ≥ 10% of completions, D1 retention ≥ 25%. If missed: fix the loop (prompt quality, timer, result screen) before adding features.

### Phase V2 — Growth and ads
**Goal:** retention loops, content scale, and AdSense revenue.

| ID | Task |
|---|---|
| V2.1 | Optional accounts (email magic link / Google), merge anonymous history, synced streaks |
| V2.2 | Country detection + country leaderboards (receipt-verified) and a daily "country vs country" board |
| V2.3 | Archive (browse and play past sets, scored against frozen distributions) |
| V2.4 | Unlimited mode (deterministic endless sets, own stats) |
| V2.5 | Themed-pack infrastructure (`Pack`, `PackPrompt`) + **Ramadan pack** (free; content separate) |
| V2.6 | PWA (manifest, offline shell, install prompt) |
| V2.7 | Embeddings (pgvector) answer clustering + alias suggestions + merge UI |
| V2.8 | Admin dashboard (auth, prompt bank, scheduling, alias merge, moderation queue, basic stats) |
| V2.9 | **AdSense integration** per §13: reserved slots, placement rules, category blocking, consent integration, Lighthouse check with ads |
| V2.10 | Dynamic OG image per score (Arabic font, tier, emoji row) |
| V2.11 | Indexable archive index + per-day pages (ISR) with the day's prompts and, **after the day ends**, frozen top answers; sitemap entries, JSON-LD, prev/next internal links (§19) |
| V2.12 | `ENTITY` validity checks for person prompts (§8.3.1): instance of human (Q5) with matching occupation, sitelink threshold, letter rule |

**Acceptance:** Ramadan pack playable end to end; admin can schedule prompts and merge aliases without touching the DB; Lighthouse performance ≥ 85 on mobile with ads enabled; past-day pages indexed in Search Console and never expose a live day's answers; ads never appear during timed play or near answer/submit/share buttons; load test 500 req/s on `/answer` with p95 < 250 ms.
**Gate to V3:** sustained DAU growth, D7 retention ≥ 12–15% (initial target), ad income measurable per country, and the content pipeline keeps at least 14 days of prompts scheduled at all times.

### Phase V3 — Multiplayer and engagement
**Goal:** a reason to play with friends and stay for longer sessions. Still no payments.

| ID | Task |
|---|---|
| V3.1 | Real-time party mode: original "hot potato" rules (a category and a shrinking fuse; players alternate naming a new valid answer not already said; fail = out; last alive wins), 2–16 players, rooms by code, public list, WebSockets + Redis pub/sub |
| V3.2 | Rating system for ranked play (Elo/Glicko-style) + quick play |
| V3.3 | Async friend challenge links ("beat my score on today's set") |
| V3.4 | Streak rank titles/cosmetics (free, original art; e.g. 5/14/30/45/60/75/100/150-day tiers) |
| V3.5 | Moderation tooling for display/room names, report flow, mute/kick, banned-words v2 |
| V3.6 | Load test and hardening (party sockets, abuse cases) |
| V3.7 | Party rooms (§9.2): lobby, live round with others' ruler markers, round reveal, podium, rules and backend. **Built early (2026-12-17) on the owner's go-ahead**; still to do: Redis-backed rooms before running more than one API instance |

**Acceptance:** a 16-player room runs without desync; offensive names never appear in public lists during testing; reconnect/leave edge cases handled.
**Gate to V4:** party rooms see healthy concurrent use and the moderation workload is manageable.

### Phase V4 — Best version (ongoing)
- **Dialect modes** (Egyptian / Gulf / Levantine / Maghrebi): dialect-aware alias tables and prompts; dialect-specific leaderboards.
- **Arabizi input** (`3asir` → عصير) and stronger cross-script merging (brands in Arabic and Latin).
- **UI languages**: French and English (Maghreb + diaspora); prompt translations flagged per prompt.
- **Mobile app wrapper** (Capacitor) with push notifications ("today's set is live"), widgets.
- **Content engine**: AI-drafted prompts with human review at scale, user-submitted prompts with voting, seasonal calendar tooling (Ramadan/Eid/tournaments), prompt quality scoring from real distributions (flag prompts with a dominant answer).
- **Quality**: drop-off analytics per prompt, auto-retire weak prompts, adaptive timer tests (A/B 25/30/40 s).
- **Platform**: read replicas, queue for async LLM/embeddings, multi-region edge, cost dashboards.
- **Growth**: creator tools (streamers play the same daily set with audience comparison), partnerships.
- **Anti-abuse**: bot detection beyond Turnstile, shadow bans, answer-farming detection.
- Monetization beyond AdSense stays deferred (see §13).

---

## 15. Testing strategy and fixtures

- **Unit (Vitest)**: normalization, tiers, scoring, receipt sign/verify, fuzzy matching, deadline logic.
- **Integration**: API against a test Postgres + Redis (testcontainers); one-run-per-player; archive does not mutate daily counts.
- **E2E (Playwright)**: mobile viewport (360×800), RTL snapshot, full run, share button output, IME composition behavior.
- **Load (k6)** in `scripts/`: `/today` and `/answer` per §11.
- **Arabic fixtures** (must pass in `normalize.test.ts`):

| Input A | Input B | Same `matchKey`? |
|---|---|---|
| أحمد | احمد | yes |
| الإسكندرية | اسكندرية | yes |
| مدرسة | مدرسه | yes |
| مِصْر | مصر | yes |
| القاهرة | قاهرة | yes |
| ٣٠٠ | 300 | yes |
| كتاب | کتاب (Persian kaf) | yes |
| مدرسة (school) | مدرس (teacher) | **no** |
| علم (flag/science) | عالم (world/scholar) | **no** |

Add a regression file of real tricky inputs collected from playtests; every production bug in canonicalization becomes a fixture.

- **Validity fixtures** (§8.3.1; must pass in the validity resolver tests, V1.11; the `ENTITY` rows from V2.12):

| Case | Prompt (source) | Input | Expected |
|---|---|---|---|
| Real celebrity | اذكر لاعب كرة قدم عربيًا (`ENTITY`) | محمد صلاح | `VALID` |
| First name, not a celebrity | اذكر مشهورًا يبدأ اسمه بحرف السين (`ENTITY`) | سامي | rejected (a given-name item is not Q5): `INVALID` or `UNCERTAIN`, no score |
| Misspelled valid answer | اذكر مدينة عربية (`CLOSED_LIST`) | الاسكندريا | confirm step: «هل تقصد الإسكندرية؟» (key length 8, distance 1) |
| 3-letter near-miss | اذكر مدينة عربية (`CLOSED_LIST`) | صوز | no auto-correct to صور (length ≤ 3); rejected (`INVALID` or `UNCERTAIN`) |
| Ambiguous fuzzy match | اذكر مدينة عربية (`CLOSED_LIST`) | طنجا | no correction offered (distance 1 from both طنجة and طنطا); resolution continues to the LLM step: rejected unless `VALID` |
| LLM timeout | اذكر شيئًا يأتي في زوجين (`OPEN`) | أقراط (unseen; validator mocked to time out) | `UNCERTAIN` → rejected as unknown (no score, may retry); request not blocked |
| Regional spelling | اذكر أكلة شعبية (`CLOSED_LIST`, list has فلافل only) | طعمية (LLM unavailable) | `UNCERTAIN` → rejected as unknown; `RejectedAnswer` row created/incremented for the review queue |
| Repeated unverified answer | اذكر أكلة شعبية (`CLOSED_LIST`) | the same `UNCERTAIN` answer from 50 players | rejected every time; never scored |

---

## 16. Metrics

Track from V1: starts, completions, completion rate, average score and distribution shape, per-prompt drop-off, share clicks by channel, D1/D7/D30 retention, streak distribution, unknown-answer (`UNCERTAIN`) rejection rate, correction-confirm rate, LLM cost per 1,000 answers, p95 latency, country mix, ad RPM by country (V2+).
Initial targets in §14 are sanity-check guesses, not industry benchmarks: replace them with your own baselines once you have real data.

---

## 17. Risks and mitigations

| Risk | Mitigation |
|---|---|
| Virality is luck | Maximize share loop and daily habit; seed through friends, student groups, WhatsApp/Telegram communities, short-video clips of surprising answers; keep cost near zero so you can wait |
| Content treadmill (49 prompts/week) | Build the pipeline in V1/V2 (§10.3); AI drafts + human review; player suggestions |
| Arabic NLP quality | Fixture-driven normalization, alias admin, embeddings in V2, human merge queue |
| LLM cost/latency | Cache verdicts by `(prompt, matchKey)` (`CanonicalAnswer`/`RejectedAnswer`), daily budget cap, timeout with fallback to `UNCERTAIN` (§8.3.1), async resolution, closed-list prompts use reference lists |
| Valid answers missing from sources (regional spellings, dialect words, new names) | `RejectedAnswer` review queue sorted by count; promote frequent ones to `VALID` `CanonicalAnswer` rows or aliases (§8.3.1) |
| Low ad revenue per Arab user | Build reach in Egypt, tune ad layout and content for Gulf audiences; revisit other revenue only if ad income proves insufficient (§13) |
| AdSense approval or policy trouble (thin content, accidental-click placement, risky categories) | Add About/Contact/Privacy/Terms and real how-to-play content in V1; follow placement rules in §12/§13; review ad reports regularly |
| Spike takes the site down | Edge caching, stateless API, Redis counters, rate limits, load tests |
| Abuse/offensive content | Filters, report flow, no public free-text before moderation tooling |
| Clone risk (competitors, impersonators) | Own brand early, verified social accounts, receipts, consider adding a "this is our only account" notice like Krillion does |
| Burnout / solo scope | Ship V0 fast, hold the gates, cut V3/V4 scope rather than compromising V1/V2 |

---

## 18. Open decisions (answer before V0.1; defaults in brackets)

1. **Name & domain** [DECIDED: Anqa / عنقاء. Still to do: check the .com/.io/.app domains, Instagram/TikTok/X handles, and what Google shows for the Latin spelling `Anqa`].
2. **Theme/metaphor** [DECIDED: mythical bird. A bird climbs the sky; rarer answers lift it higher; tiers are birds from Dove up to the Anqa. Avoid Krillion's water/depth and pufferfish theme. Original art only].
3. **Prompt timer** [30 s; test 25/30/40 later].
4. **Daily reset** [midnight `Asia/Riyadh` = 21:00 UTC].
5. **UI language at launch** [Arabic only; add French/English in V4].
6. **LLM provider and monthly budget** [DECIDED 2026-12-08: no LLM in V1. Validity comes from seed lists, Wikidata imports and the admin review queue; revisit before V2. When enabled: Anthropic API, small model for validity, stronger for drafting, with a daily cap].
7. **Hosting accounts** [DECIDED 2026-12-08: Neon (Postgres) + Upstash (Redis) free tiers, used for development too. Domain, web/API hosting and Cloudflare are decided before V1.7. V0 ran on the owner's PC behind a Cloudflare quick tunnel. 2026-12-09: no spending for now, free tiers and free subdomains only; a domain (needed for the Cloudflare zone and AdSense) waits; hosting still open].
8. **Analytics choice** [DECIDED 2026-12-08: Umami/Plausible (privacy-friendly), not GA4].
9. **Who reviews Arabic content** [owner + one native-speaker friend].
10. **AdSense readiness** [apply once V1 is public with About, Contact, Privacy and Terms pages; ads go live in V2].
11. **Web framework** [Next.js App Router for SEO; plain Vite only if you accept weak organic search].

---

## 19. SEO and discoverability

### 19.1 Why it matters here
Most early traffic will come from WhatsApp/social shares and direct visits, but search gives steady free traffic, and AdSense approval depends on real, indexable content. Daily games also attract "today's answers/hints" searches: a fan-made companion site for Krillion already exists ("Krillion Hints", listed Dec 2026). Our own post-day answers pages can capture that intent.

### 19.2 Rendering strategy
- Every page that should rank must arrive as **full HTML from the server** (static, ISR or SSR), not as an empty shell filled by JavaScript. Google recommends server-side rendering, static rendering or hydration, and describes dynamic rendering as a deprecated workaround (https://developers.google.com/search/docs/crawling-indexing/javascript/dynamic-rendering). The game screen itself may be a client component.
- Page types:

| Page | URL | Rendering | Indexable |
|---|---|---|---|
| Home | `/` | Static | Yes |
| How to play (real Arabic text, examples) | `/how-to-play` | Static | Yes |
| About / Contact / Privacy / Terms | `/about` etc. | Static | Yes |
| Archive index | `/archive` | ISR | Yes |
| Day page (past days) | `/day/[n]` | ISR | Yes: prompts + frozen top answers (profanity-filtered) |
| Day page (today) | `/day/[n]` | ISR | Prompts only; **no answers** until the day ends |
| Theme/pack pages | `/themes/[slug]` | ISR | Yes (V2) |
| Run, results, share-with-score URLs, `/api`, `/admin`, party rooms | various | n/a | **No** (`noindex` + disallow in robots) |

- **Spoiler/integrity rule:** answers are never published while the day is live (§8.7). Use ASCII slugs (`/day/145`) so shared links never break; titles and content stay Arabic.

### 19.3 Technical checklist
- `<html lang="ar" dir="rtl">`; add `hreflang` (`ar`, later `fr`/`en`, plus `x-default`) when more languages ship (V4).
- Unique Arabic `<title>` and meta description per page; one `<h1>` per page; canonical URLs; no duplicate content between `/` and today's day page.
- Open Graph and Twitter card tags with a per-page image (dynamic OG images from V2).
- `sitemap.xml` (home, how-to-play, archive, day pages, theme pages) and `robots.txt` (allow crawling, never block JS/CSS; disallow `/api`, `/admin`, run/result paths). Submit to Google Search Console and Bing Webmaster Tools.
- Real HTTP 404 for missing days (avoid soft 404s).
- JSON-LD (schema.org): `WebSite`, `Organization`, `BreadcrumbList` on day pages, `VideoGame` or `WebApplication` for the game. Expected rich-result impact is small; do it cheaply. Do not plan around FAQ rich results (Google has restricted them).
- Core Web Vitals (LCP, INP, CLS) on mid-range Android; ads must not cause layout shift (reserve slot heights, §13).
- Internal links: Home → Archive → Day pages with prev/next; "yesterday's answers" link on the results screen.
- Arabic alt text for images; accessible heading structure.

### 19.4 Content and keyword strategy
- Research real Arabic queries with Search Console, Google Trends and Keyword Planner before choosing targets; do not assume volumes. Candidate query families to validate: the game name, "daily game" / "لعبة يومية", "today's answers" / "إجابات اليوم", and per-category variants. Arabic spelling variants (hamza, ة/ه) appear in real queries; use the natural forms in copy rather than keyword stuffing.
- Day pages must carry real value (prompts, top answers, short context), not boilerplate. Do not mass-generate near-empty pages: Google's spam policies target scaled low-value content, and AdSense rejects thin sites.
- Guides (V4): "how to score higher", "rarest answers by category" — only after retention is proven; original writing, human-reviewed.

### 19.5 Measurement
Search Console (indexing coverage, queries, Core Web Vitals), Bing Webmaster Tools, organic share of sessions, indexed-page count vs sitemap count, crawl errors, and per-day-page impressions/clicks after publish.

### 19.6 Phase mapping
- **V0:** use Next.js metadata API from the start; nothing indexable yet.
- **V1:** V1.10 SEO foundations (static pages, metadata, sitemap, robots, Search Console).
- **V2:** V2.11 archive index + day pages, JSON-LD, dynamic OG images, theme/pack pages, internal linking.
- **V4:** `hreflang` for French/English, guide content.

---

## 20. References (checked 2026-12-07)

- Krillion (observed directly): https://krillion.io
- Third-party traffic estimate: SimilarLabs, https://similarlabs.com/p/krillion-official (methodology unspecified)
- Ad revenue split interview: https://www.pocketgamer.biz/fitnots-abdallah-elshabrawy-culture-gets-a-game-noticed-quality-keeps-players/
- Precedent for Arabic daily word game: AlWird (Arabic Wordle), https://www.thenationalnews.com/arts-culture/2022/02/01/alwird-theres-now-an-arabic-version-of-the-viral-game-wordle
- Google on rendering for search (dynamic rendering deprecated; SSR/static/hydration preferred): https://developers.google.com/search/docs/crawling-indexing/javascript/dynamic-rendering
- Fan companion site precedent: https://www.betterlaunch.co/product/krillion-hints
