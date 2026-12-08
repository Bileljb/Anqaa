/**
 * Postgres GameStore (V1.3). Prompts are settled with conditional updates on RunAnswer, so a
 * concurrent or replayed request finds the row already settled and changes nothing. Counts live
 * in AnswerCount until V1.4 moves them to Redis.
 */
import type { TierId } from '@anqa/shared';
import { Prisma } from '../../generated/prisma/client';
import type { AcceptInput, DayContent, GameStore, PromptCounts, RunState } from '../services/store';
import type { Db } from './client';

/** Placeholder tier while an accept transaction is open; never visible outside it. */
const PENDING = 'pending';

const runInclude = { answers: true } satisfies Prisma.RunInclude;
type RunRow = Prisma.RunGetPayload<{ include: typeof runInclude }>;

function toState(run: RunRow, positions: number): RunState {
  const byPosition = new Map(run.answers.map((a) => [a.position, a]));
  return {
    id: run.id,
    playerId: run.playerId,
    dailySetId: run.dailySetId ?? '',
    finishedAt: run.finishedAt,
    score: run.score,
    slots: Array.from({ length: positions }, (_, i) => {
      const a = byPosition.get(i + 1);
      return {
        position: i + 1,
        shownAt: a?.shownAt ?? null,
        tier: a?.tier ?? null,
        canonicalId: a?.canonicalId ?? null,
        points: a?.points ?? 0,
      };
    }),
  };
}

export class PrismaStore implements GameStore {
  constructor(private readonly db: Db) {}

  async loadDay(date: string): Promise<DayContent | null> {
    const set = await this.db.dailySet.findUnique({
      where: { date },
      include: {
        prompts: {
          orderBy: { position: 'asc' },
          include: {
            prompt: {
              select: {
                id: true,
                textAr: true,
                letterRule: true,
                answers: {
                  where: { validity: 'VALID' },
                  select: { id: true, display: true, matchKey: true, priorShare: true },
                },
              },
            },
          },
        },
      },
    });
    if (!set) return null;
    const promptIds = set.prompts.map((sp) => sp.promptId);
    const aliases = await this.db.answerAlias.findMany({
      where: { canonical: { promptId: { in: promptIds }, validity: 'VALID' } },
      select: { aliasKey: true, canonicalId: true, canonical: { select: { promptId: true } } },
    });
    return {
      dailySetId: set.id,
      date: set.date,
      dayNumber: set.dayNumber,
      prompts: set.prompts.map((sp) => ({
        position: sp.position,
        promptId: sp.promptId,
        textAr: sp.prompt.textAr,
        letterRule: sp.prompt.letterRule,
        answers: sp.prompt.answers.map((a) => ({
          id: a.id,
          display: a.display,
          key: a.matchKey,
          priorShare: a.priorShare ?? undefined,
        })),
        aliases: new Map(
          aliases
            .filter((a) => a.canonical.promptId === sp.promptId)
            .map((a) => [a.aliasKey, a.canonicalId]),
        ),
      })),
    };
  }

  async startRun(playerId: string, dailySetId: string, positions: number): Promise<RunState> {
    const where = { playerId, dailySetId, mode: 'DAILY' as const };
    const existing = await this.db.run.findFirst({ where, include: runInclude });
    if (existing) return toState(existing, positions);
    await this.db.player.upsert({ where: { id: playerId }, create: { id: playerId }, update: {} });
    try {
      return toState(await this.db.run.create({ data: where, include: runInclude }), positions);
    } catch (err) {
      // Two starts raced; the unique (player, set, mode) constraint let one through.
      if (!(err instanceof Prisma.PrismaClientKnownRequestError && err.code === 'P2002')) throw err;
      return toState(await this.db.run.findFirstOrThrow({ where, include: runInclude }), positions);
    }
  }

  async getRun(runId: string, positions: number): Promise<RunState | null> {
    const run = await this.db.run.findUnique({ where: { id: runId }, include: runInclude });
    return run && toState(run, positions);
  }

  async markShown(runId: string, position: number, at: Date): Promise<Date> {
    await this.db.runAnswer.createMany({
      data: [{ runId, position, rawInput: '', shownAt: at }],
      skipDuplicates: true,
    });
    const row = await this.db.runAnswer.findUniqueOrThrow({
      where: { runId_position: { runId, position } },
      select: { shownAt: true },
    });
    return row.shownAt;
  }

  async accept(
    input: AcceptInput,
    score: (count: number, total: number) => { tier: TierId; points: number },
  ) {
    return this.db.$transaction(async (tx) => {
      // Claim the prompt: only one request can move it from open to settled.
      const { count: claimed } = await tx.runAnswer.updateMany({
        where: {
          runId: input.runId,
          position: input.position,
          tier: null,
          shownAt: { gte: input.shownAfter },
        },
        data: {
          tier: PENDING,
          canonicalId: input.canonicalId,
          rawInput: input.rawInput,
          submittedAt: input.at,
        },
      });
      if (claimed !== 1) return null;
      const [row] = await tx.$queryRaw<{ count: number }[]>`
        INSERT INTO "AnswerCount" ("dailySetId", "position", "canonicalId", "count")
        VALUES (${input.dailySetId}, ${input.position}, ${input.canonicalId}, 1)
        ON CONFLICT ("dailySetId", "position", "canonicalId")
        DO UPDATE SET "count" = "AnswerCount"."count" + 1
        RETURNING "count"`;
      const sum = await tx.answerCount.aggregate({
        where: { dailySetId: input.dailySetId, position: input.position },
        _sum: { count: true },
      });
      const count = row!.count;
      const result = score(count, sum._sum.count ?? count);
      await tx.runAnswer.update({
        where: { runId_position: { runId: input.runId, position: input.position } },
        data: { tier: result.tier, points: result.points },
      });
      return { ...result, count };
    });
  }

  async timeout(runId: string, positions: number[]): Promise<void> {
    await this.db.runAnswer.updateMany({
      where: { runId, position: { in: positions }, tier: null },
      data: { tier: 'timeout', points: 0 },
    });
  }

  async counts(dailySetId: string, position: number): Promise<PromptCounts> {
    const rows = await this.db.answerCount.findMany({
      where: { dailySetId, position },
      select: { canonicalId: true, count: true },
    });
    return {
      byCanonical: new Map(rows.map((r) => [r.canonicalId, r.count])),
      total: rows.reduce((sum, r) => sum + r.count, 0),
    };
  }

  async finishRun(runId: string, score: number, at: Date): Promise<number> {
    await this.db.run.updateMany({
      where: { id: runId, finishedAt: null },
      data: { finishedAt: at, score },
    });
    const run = await this.db.run.findUniqueOrThrow({
      where: { id: runId },
      select: { score: true },
    });
    return run.score;
  }

  async finishedScores(dailySetId: string): Promise<number[]> {
    const runs = await this.db.run.findMany({
      where: { dailySetId, mode: 'DAILY', finishedAt: { not: null } },
      select: { score: true },
    });
    return runs.map((r) => r.score);
  }
}
