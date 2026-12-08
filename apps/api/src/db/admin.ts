/** Database side of the admin CLI (V1.2): prompt bank and daily sets (PROJECT_SPEC §10.3). */
import type { SeedPrompt } from '@anqa/content';
import { addDays, dayNumberFor } from '@anqa/shared';
import type { PromptStatus } from '../../generated/prisma/client';
import { approvalProblems } from '../services/prompt-admin';
import { planSchedule, shortfall, type DayPlan } from '../services/schedule';
import type { Db } from './client';
import { TX_OPTIONS, upsertSeedPrompt } from './prompts';
import { toSeedRows } from './seed-data';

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
