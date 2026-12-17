/** Database side of the admin CLI (V1.2): prompt bank and daily sets (PROJECT_SPEC §10.3). */
import type { SeedPrompt } from '@anqa/content';
import { ADMIN_ACCEPT_PRIOR, addDays, dayNumberFor, matchesLetterRule } from '@anqa/shared';
import type { PromptStatus } from '../../generated/prisma/client';
import { approvalProblems } from '../services/prompt-admin';
import { planRekey, type RekeyPlan } from '../services/rekey';
import { planSchedule, shortfall, type DayPlan } from '../services/schedule';
import type { ImportPlan } from '../services/wikidata';
import type { Db } from './client';
import { TX_OPTIONS, upsertSeedPrompt } from './prompts';
import { seedKey, toSeedRows } from './seed-data';
import { rescaleSitelinkPriors } from './sitelink-priors';

export async function listPrompts(db: Db, status?: PromptStatus) {
  const prompts = await db.prompt.findMany({
    where: status ? { status } : {},
    orderBy: [{ status: 'asc' }, { createdAt: 'asc' }, { slug: 'asc' }],
    include: { _count: { select: { answers: { where: { validity: 'VALID' } } } } },
  });
  return prompts.map((p) => ({
    slug: p.slug,
    status: p.status,
    difficulty: p.difficulty,
    category: p.category,
    validitySource: p.validitySource,
    answers: p._count.answers,
    textAr: p.textAr,
  }));
}

/**
 * Adds or updates prompts from a validated file. Existing prompts may only be changed while
 * DRAFT; nothing is written if any of them is past DRAFT or does not map to rows.
 */
export async function addPrompts(db: Db, prompts: SeedPrompt[]): Promise<string[]> {
  const rows = prompts.map(toSeedRows);
  const locked = await db.prompt.findMany({
    where: { slug: { in: rows.map((r) => r.slug) }, status: { not: 'DRAFT' } },
    select: { slug: true, status: true },
  });
  if (locked.length > 0)
    throw new Error(
      `only DRAFT prompts can be changed: ${locked.map((p) => `${p.slug} (${p.status})`).join(', ')}`,
    );
  await db.$transaction(async (tx) => {
    for (const row of rows) await upsertSeedPrompt(tx, row);
  }, TX_OPTIONS);
  return rows.map((r) => `${r.slug}: ${r.answers.length} answers`);
}

/** DRAFT → APPROVED behind the §10.3 gate. */
export async function approvePrompt(db: Db, slug: string, allowShortList: boolean): Promise<void> {
  const prompt = await db.prompt.findUnique({
    where: { slug },
    include: { _count: { select: { answers: { where: { validity: 'VALID' } } } } },
  });
  if (!prompt) throw new Error(`no prompt ${slug}`);
  const problems = approvalProblems(
    {
      status: prompt.status,
      validitySource: prompt.validitySource,
      validAnswers: prompt._count.answers,
    },
    allowShortList,
  );
  if (problems.length > 0) throw new Error(`cannot approve ${slug}:\n  ${problems.join('\n  ')}`);
  // Conditional update: a concurrent approve/schedule cannot be overwritten.
  const { count } = await db.prompt.updateMany({
    where: { slug, status: 'DRAFT' },
    data: { status: 'APPROVED' },
  });
  if (count !== 1) throw new Error(`${slug} changed while approving; retry`);
}

/** Any status except SCHEDULED (clear its day first) → RETIRED. */
export async function retirePrompt(db: Db, slug: string): Promise<void> {
  const { count } = await db.prompt.updateMany({
    where: { slug, status: { notIn: ['SCHEDULED', 'RETIRED'] } },
    data: { status: 'RETIRED' },
  });
  if (count === 1) return;
  const prompt = await db.prompt.findUnique({ where: { slug }, select: { status: true } });
  if (!prompt) throw new Error(`no prompt ${slug}`);
  throw new Error(
    prompt.status === 'SCHEDULED'
      ? `${slug} is scheduled; clear its day first`
      : `${slug} is already RETIRED`,
  );
}

/** SCHEDULED prompts whose day is over become USED. Returns how many changed. */
export async function markUsed(db: Db, today: string): Promise<number> {
  const { count } = await db.prompt.updateMany({
    where: { status: 'SCHEDULED', dailySlots: { some: { dailySet: { date: { lt: today } } } } },
    data: { status: 'USED' },
  });
  return count;
}

/**
 * Dev only (assertDevOnly in the CLI): finished days' prompts become USED, then every USED
 * prompt goes back to APPROVED so the small V0 bank can be scheduled again. Returns how many.
 */
export async function recyclePrompts(db: Db, today: string): Promise<number> {
  await markUsed(db, today);
  const { count } = await db.prompt.updateMany({
    where: { status: 'USED' },
    data: { status: 'APPROVED' },
  });
  return count;
}

export interface ScheduleOptions {
  today: string;
  days: number;
  epochDay: string;
  /** Dev only: write the days that can be filled instead of failing. */
  allowPartial: boolean;
}

export interface ScheduleResult {
  markedUsed: number;
  existing: string[];
  created: DayPlan[];
  unfilled: string[];
  /** Why the pool ran out, when `unfilled` is not empty. */
  reason?: string;
}

/**
 * Fills every date in [today, today + days) that has no set yet from the APPROVED pool
 * (oldest first), marks the picked prompts SCHEDULED and finished days' prompts USED.
 * Without `allowPartial`, throws and writes no set unless every date can be filled.
 */
export async function scheduleDays(db: Db, opts: ScheduleOptions): Promise<ScheduleResult> {
  const markedUsed = await markUsed(db, opts.today);
  const window = Array.from({ length: opts.days }, (_, i) => addDays(opts.today, i));
  const existing = (
    await db.dailySet.findMany({ where: { date: { in: window } }, select: { date: true } })
  ).map((s) => s.date);
  const missing = window.filter((d) => !existing.includes(d));

  const pool = await db.prompt.findMany({
    where: { status: 'APPROVED' },
    orderBy: [{ createdAt: 'asc' }, { slug: 'asc' }],
    select: { id: true, slug: true, category: true, difficulty: true },
  });
  const { days, unfilled } = planSchedule(missing, pool);
  const usedIds = new Set(days.flatMap((d) => d.prompts.map((p) => p.id)));
  const reason =
    unfilled.length > 0 ? shortfall(pool.filter((p) => !usedIds.has(p.id))) : undefined;
  if (unfilled.length > 0 && !opts.allowPartial)
    throw new Error(
      `cannot fill ${unfilled.length} of ${opts.days} days (${unfilled.join(', ')}): ${reason}. ` +
        'Approve more prompts; nothing was scheduled.',
    );

  if (days.length > 0)
    await db.$transaction(async (tx) => {
      for (const day of days)
        await tx.dailySet.create({
          data: {
            date: day.date,
            dayNumber: dayNumberFor(day.date, opts.epochDay),
            prompts: {
              create: day.prompts.map((p, i) => ({ position: i + 1, promptId: p.id })),
            },
          },
        });
      const { count } = await tx.prompt.updateMany({
        where: { id: { in: [...usedIds] }, status: 'APPROVED' },
        data: { status: 'SCHEDULED' },
      });
      if (count !== usedIds.size)
        throw new Error('prompt statuses changed while scheduling; retry');
    }, TX_OPTIONS);

  return { markedUsed, existing, created: days, unfilled, reason };
}

/** Sets from `from` on (inclusive), in date order, with their prompts by position. */
export async function showSchedule(db: Db, from: string) {
  const sets = await db.dailySet.findMany({
    where: { date: { gte: from } },
    orderBy: { date: 'asc' },
    include: {
      prompts: {
        orderBy: { position: 'asc' },
        include: { prompt: { select: { slug: true, difficulty: true, category: true } } },
      },
    },
  });
  return sets.map((s) => ({
    date: s.date,
    dayNumber: s.dayNumber,
    prompts: s.prompts.map((sp) => ({ position: sp.position, ...sp.prompt })),
  }));
}

/** Deletes a future day's set and returns its prompts to APPROVED. Today and past days are frozen. */
export async function clearDay(db: Db, date: string, today: string): Promise<string[]> {
  if (date <= today) throw new Error(`${date} is not in the future (today is ${today})`);
  return db.$transaction(async (tx) => {
    const set = await tx.dailySet.findUnique({
      where: { date },
      include: { prompts: { include: { prompt: { select: { slug: true } } } } },
    });
    if (!set) throw new Error(`no set on ${date}`);
    await tx.dailySetPrompt.deleteMany({ where: { dailySetId: set.id } });
    await tx.dailySet.delete({ where: { id: set.id } });
    await tx.prompt.updateMany({
      where: { id: { in: set.prompts.map((p) => p.promptId) }, status: 'SCHEDULED' },
      data: { status: 'APPROVED' },
    });
    return set.prompts.map((p) => p.prompt.slug);
  }, TX_OPTIONS);
}

// --- Review queue (V1.11, §8.3.1) ---

export async function reviewList(
  db: Db,
  opts: {
    slug?: string | undefined;
    min: number;
    limit: number;
    verdict?: 'INVALID' | 'UNCERTAIN';
  },
) {
  const rows = await db.rejectedAnswer.findMany({
    where: {
      count: { gte: opts.min },
      verdict: opts.verdict ?? 'UNCERTAIN',
      ...(opts.slug ? { promptId: await promptIdOf(db, opts.slug) } : {}),
    },
    orderBy: [{ count: 'desc' }, { firstSeen: 'asc' }],
    take: opts.limit,
  });
  const prompts = await db.prompt.findMany({
    where: { id: { in: [...new Set(rows.map((r) => r.promptId))] } },
    select: { id: true, slug: true },
  });
  const slugOf = new Map(prompts.map((p) => [p.id, p.slug]));
  return rows.map((r) => ({
    slug: slugOf.get(r.promptId) ?? r.promptId,
    key: r.key,
    verdict: r.verdict,
    source: r.source,
    count: r.count,
  }));
}

async function promptIdOf(db: Db, slug: string, key?: string): Promise<string> {
  const p = await db.prompt.findUnique({ where: { slug }, select: { id: true, letterRule: true } });
  if (!p) throw new Error(`no prompt ${slug}`);
  // Players' answers failing the letter rule are rejected before lookup, so this could never match.
  if (key !== undefined && p.letterRule && !matchesLetterRule(key, p.letterRule))
    throw new Error(`"${key}" does not start with ${p.letterRule}`);
  return p.id;
}

/** Normalized key (§8.1); throws for input that players could never match. */
const reviewKey = seedKey;

/** Throws if `key` already resolves to an answer of the prompt (as an answer or an alias). */
async function assertUnused(db: Db, promptId: string, key: string): Promise<void> {
  const [answer, alias] = await Promise.all([
    db.canonicalAnswer.findUnique({ where: { promptId_matchKey: { promptId, matchKey: key } } }),
    db.answerAlias.findUnique({ where: { promptId_aliasKey: { promptId, aliasKey: key } } }),
  ]);
  if (answer || alias) throw new Error(`"${key}" is already a valid answer or alias`);
}

/**
 * Promotes `input` to a VALID answer (source ADMIN) and removes it from the queue. Its prior
 * defaults to ADMIN_ACCEPT_PRIOR (§8.4), not the unseen epsilon.
 */
export async function reviewAccept(
  db: Db,
  slug: string,
  input: string,
  display?: string,
  priorShare: number = ADMIN_ACCEPT_PRIOR,
): Promise<string> {
  if (!Number.isFinite(priorShare) || priorShare < 0 || priorShare > 1)
    throw new Error(`prior must be a number from 0 to 1, got ${priorShare}`);
  const key = reviewKey(input);
  const promptId = await promptIdOf(db, slug, key);
  await assertUnused(db, promptId, key);
  await db.$transaction([
    db.canonicalAnswer.create({
      data: {
        promptId,
        display: display ?? input,
        matchKey: key,
        source: 'ADMIN',
        checkedAt: new Date(),
        priorShare,
      },
    }),
    db.rejectedAnswer.deleteMany({ where: { promptId, key } }),
  ]);
  await rescaleSitelinkPriors(db, promptId);
  return key;
}

/** Maps `input` to an existing answer (given by its display or any spelling of it). */
export async function reviewAlias(
  db: Db,
  slug: string,
  input: string,
  target: string,
): Promise<string> {
  const key = reviewKey(input);
  const promptId = await promptIdOf(db, slug, key);
  const targetKey = reviewKey(target);
  const canonical =
    (await db.canonicalAnswer.findUnique({
      where: { promptId_matchKey: { promptId, matchKey: targetKey } },
    })) ??
    (
      await db.answerAlias.findUnique({
        where: { promptId_aliasKey: { promptId, aliasKey: targetKey } },
        include: { canonical: true },
      })
    )?.canonical;
  if (!canonical || canonical.validity !== 'VALID')
    throw new Error(`${slug} has no valid answer "${target}"`);
  await assertUnused(db, promptId, key);
  await db.$transaction([
    db.answerAlias.create({ data: { promptId, aliasKey: key, canonicalId: canonical.id } }),
    db.rejectedAnswer.deleteMany({ where: { promptId, key } }),
  ]);
  return canonical.display;
}

/** Marks `input` INVALID (source ADMIN): players then see «غير صالح». */
export async function reviewReject(db: Db, slug: string, input: string): Promise<string> {
  const promptId = await promptIdOf(db, slug);
  const key = reviewKey(input);
  await assertUnused(db, promptId, key);
  const data = { verdict: 'INVALID' as const, source: 'ADMIN' as const, checkedAt: new Date() };
  await db.rejectedAnswer.upsert({
    where: { promptId_key: { promptId, key } },
    create: { promptId, key, ...data },
    update: data,
  });
  return key;
}

// --- Wikidata import (V1.11, §8.3.1) ---

/** Every key the prompt resolves (answers and aliases) → its answer's match key. */
export async function promptKeys(db: Db, slug: string) {
  const prompt = await db.prompt.findUnique({
    where: { slug },
    select: {
      id: true,
      letterRule: true,
      answers: {
        select: { matchKey: true, aliases: { select: { aliasKey: true, promptId: true } } },
      },
    },
  });
  if (!prompt) throw new Error(`no prompt ${slug}`);
  const keys = new Map<string, string>();
  for (const a of prompt.answers) {
    keys.set(a.matchKey, a.matchKey);
    for (const al of a.aliases) if (al.promptId === prompt.id) keys.set(al.aliasKey, a.matchKey);
  }
  return { promptId: prompt.id, letterRule: prompt.letterRule, keys };
}

/**
 * Writes an import plan: new VALID answers (source WIKIDATA) and aliases, in one transaction.
 * Keys that became valid leave the review queue.
 */
export async function applyImport(db: Db, promptId: string, plan: ImportPlan): Promise<void> {
  const now = new Date();
  // Batched: a few statements whatever the list size.
  await db.$transaction(async (tx) => {
    await tx.canonicalAnswer.createMany({
      data: plan.answers.map((a) => ({
        promptId,
        display: a.display,
        matchKey: a.matchKey,
        source: 'WIKIDATA' as const,
        checkedAt: now,
        sitelinks: a.sitelinks,
        priorShare: a.priorShare,
      })),
    });
    if (plan.sitelinks.length > 0)
      // Backfill for answers imported before sitelinks were stored: one statement; a prior set
      // by hand (CSV import) is kept.
      await tx.$executeRaw`
        UPDATE "CanonicalAnswer" AS a
        SET "sitelinks" = t.n, "priorShare" = COALESCE(a."priorShare", t.prior)
        FROM unnest(
          ${plan.sitelinks.map((s) => s.matchKey)}::text[],
          ${plan.sitelinks.map((s) => s.sitelinks)}::int[],
          ${plan.sitelinks.map((s) => s.priorShare)}::float8[]
        ) AS t(k, n, prior)
        WHERE a."promptId" = ${promptId} AND a."matchKey" = t.k
          AND a."source" = 'WIKIDATA'::"AnswerSource" AND a."sitelinks" IS NULL`;
    const targets = [
      ...plan.answers.map((a) => a.matchKey),
      ...plan.aliases.map((a) => a.matchKey),
    ];
    const ids = new Map(
      (
        await tx.canonicalAnswer.findMany({
          where: { promptId, matchKey: { in: targets } },
          select: { id: true, matchKey: true },
        })
      ).map((r) => [r.matchKey, r.id]),
    );
    await tx.answerAlias.createMany({
      data: [
        ...plan.answers.flatMap((a) =>
          a.aliasKeys.map((aliasKey) => ({ aliasKey, matchKey: a.matchKey })),
        ),
        ...plan.aliases,
      ].map(({ aliasKey, matchKey }) => ({ promptId, aliasKey, canonicalId: ids.get(matchKey)! })),
    });
    const valid = [
      ...plan.answers.flatMap((a) => [a.matchKey, ...a.aliasKeys]),
      ...plan.aliases.map((a) => a.aliasKey),
    ];
    await tx.rejectedAnswer.deleteMany({
      where: { promptId, key: { in: valid }, verdict: 'UNCERTAIN' },
    });
    await rescaleSitelinkPriors(tx, promptId);
  }, TX_OPTIONS);
}

/** The prompt's WIKIDATA answers: match key → alias keys (for `staleAnswers`). */
export async function wikidataAnswers(db: Db, promptId: string): Promise<Map<string, string[]>> {
  const rows = await db.canonicalAnswer.findMany({
    where: { promptId, source: 'WIKIDATA' },
    select: { matchKey: true, aliases: { select: { aliasKey: true } } },
  });
  return new Map(rows.map((r) => [r.matchKey, r.aliases.map((a) => a.aliasKey)]));
}

/**
 * Deletes WIKIDATA answers (and their spellings) by match key, in one transaction. An answer a
 * player already gave is kept: counts and run answers point at it by id.
 */
export async function pruneAnswers(
  db: Db,
  promptId: string,
  matchKeys: readonly string[],
): Promise<{ removed: string[]; played: string[] }> {
  if (matchKeys.length === 0) return { removed: [], played: [] };
  return db.$transaction(async (tx) => {
    const answers = await tx.canonicalAnswer.findMany({
      where: { promptId, source: 'WIKIDATA', matchKey: { in: [...matchKeys] } },
      select: { id: true, matchKey: true },
    });
    const ids = answers.map((a) => a.id);
    const used = new Set([
      ...(
        await tx.answerCount.findMany({
          where: { canonicalId: { in: ids } },
          select: { canonicalId: true },
        })
      ).map((r) => r.canonicalId),
      ...(
        await tx.runAnswer.findMany({
          where: { canonicalId: { in: ids } },
          select: { canonicalId: true },
        })
      ).map((r) => r.canonicalId!),
    ]);
    const doomed = answers.filter((a) => !used.has(a.id));
    const doomedIds = doomed.map((a) => a.id);
    await tx.answerAlias.deleteMany({ where: { canonicalId: { in: doomedIds } } });
    await tx.canonicalAnswer.deleteMany({ where: { id: { in: doomedIds } } });
    await rescaleSitelinkPriors(tx, promptId);
    return {
      removed: doomed.map((a) => a.matchKey),
      played: answers.filter((a) => used.has(a.id)).map((a) => a.matchKey),
    };
  }, TX_OPTIONS);
}

// --- Player feedback and suggestions (§3.3, §10) ---

/** Rating count and average per day, newest first. */
export async function feedbackSummary(db: Db, days: number) {
  const sets = await db.dailySet.findMany({
    orderBy: { date: 'desc' },
    take: days,
    select: { id: true, date: true, dayNumber: true },
  });
  const stats = await db.feedback.groupBy({
    by: ['dailySetId'],
    where: { dailySetId: { in: sets.map((s) => s.id) } },
    _count: { _all: true },
    _avg: { rating: true },
  });
  const byId = new Map(stats.map((s) => [s.dailySetId, s]));
  return sets.map((s) => ({
    date: s.date,
    dayNumber: s.dayNumber,
    ratings: byId.get(s.id)?._count._all ?? 0,
    average: byId.get(s.id)?._avg.rating ?? null,
  }));
}

export async function listSuggestions(db: Db, status: string, limit: number) {
  return db.suggestion.findMany({
    where: { status },
    orderBy: { createdAt: 'asc' },
    take: limit,
    select: { id: true, text: true, createdAt: true },
  });
}

/** Marks suggestions as handled, e.g. "done" (became a prompt) or "rejected". */
export async function markSuggestions(db: Db, ids: string[], status: string): Promise<number> {
  const { count } = await db.suggestion.updateMany({
    where: { id: { in: ids } },
    data: { status },
  });
  return count;
}

// --- Rekey (§8.1 normalization changes) ---

/** Plans `planRekey` over every stored key; writes it in one transaction when `apply`. */
export async function rekeyStoredKeys(db: Db, apply: boolean): Promise<RekeyPlan> {
  const [answers, aliases, rejected] = await Promise.all([
    db.canonicalAnswer.findMany({ select: { id: true, promptId: true, matchKey: true } }),
    db.answerAlias.findMany({
      select: { id: true, promptId: true, aliasKey: true, canonicalId: true },
    }),
    db.rejectedAnswer.findMany({
      select: { promptId: true, key: true, verdict: true, count: true },
    }),
  ]);
  const plan = planRekey({
    answers: answers.map((a) => ({ id: a.id, promptId: a.promptId, key: a.matchKey })),
    aliases: aliases.map((a) => ({ ...a, key: a.aliasKey })),
    rejected,
  });
  if (!apply) return plan;
  await db.$transaction(async (tx) => {
    await tx.answerAlias.deleteMany({ where: { id: { in: plan.dropAliases.map((a) => a.id) } } });
    for (const a of plan.answers)
      await tx.canonicalAnswer.update({ where: { id: a.id }, data: { matchKey: a.to } });
    for (const a of plan.aliases)
      await tx.answerAlias.update({ where: { id: a.id }, data: { aliasKey: a.to } });
    for (const r of plan.rejected) {
      const from = { promptId_key: { promptId: r.promptId, key: r.from } };
      if (!r.merge) {
        await tx.rejectedAnswer.update({ where: from, data: { key: r.to } });
        continue;
      }
      await tx.rejectedAnswer.update({
        where: { promptId_key: { promptId: r.promptId, key: r.to } },
        data: { count: { increment: r.count } },
      });
      await tx.rejectedAnswer.delete({ where: from });
    }
  }, TX_OPTIONS);
  return plan;
}
