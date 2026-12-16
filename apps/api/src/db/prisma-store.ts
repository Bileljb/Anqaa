/**
 * Postgres GameStore (V1.3). A prompt is claimed with a conditional update on RunAnswer, so a
 * concurrent or replayed request finds it taken and changes nothing. Also the durable side of the
 * Redis counters (V1.4): AnswerCount is rebuilt from and flushed to here.
 */
import type { TierId } from '@anqa/shared';
import { Prisma } from '../../generated/prisma/client';
import type { DurableCounts } from '../services/counters';
import type { RejectCount, RejectSink } from '../services/reject-log';
import type { ClaimInput, DayContent, GameStore, RunState } from '../services/store';
import type { Db } from './client';

/** Tier of a prompt claimed by an answer in flight; the engine sees it as open (see toState). */
const CLAIMED = 'claimed';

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
        // A claim left behind by a crash stays unusable and times out like an open prompt.
        tier: a?.tier === CLAIMED ? null : (a?.tier ?? null),
        canonicalId: a?.canonicalId ?? null,
        points: a?.points ?? 0,
      };
    }),
  };
}

export class PrismaStore implements GameStore, DurableCounts, RejectSink {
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
    const invalid = await this.db.rejectedAnswer.findMany({
      where: { promptId: { in: promptIds }, verdict: 'INVALID' },
      select: { promptId: true, key: true },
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
        invalid: new Set(invalid.filter((r) => r.promptId === sp.promptId).map((r) => r.key)),
      })),
    };
  }

  async startRun(playerId: string, dailySetId: string, positions: number): Promise<RunState> {
    const where = { playerId, dailySetId, mode: 'DAILY' as const };
    const existing = await this.db.run.findFirst({ where, include: runInclude });
    if (existing) return toState(existing, positions);
    // INSERT … ON CONFLICT DO NOTHING: a Prisma upsert is a read then a create here, so racing
    // first starts of a new player both tried the create and one failed on Player_pkey.
    await this.db.player.createMany({ data: [{ id: playerId }], skipDuplicates: true });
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

  async claim(input: ClaimInput): Promise<boolean> {
    // Conditional update: only one request can move the prompt from open to claimed.
    const { count } = await this.db.runAnswer.updateMany({
      where: {
        runId: input.runId,
        position: input.position,
        tier: null,
        shownAt: { gte: input.shownAfter },
      },
      data: {
        tier: CLAIMED,
        canonicalId: input.canonicalId,
        rawInput: input.rawInput,
        submittedAt: input.at,
      },
    });
    return count === 1;
  }

  async settle(runId: string, position: number, tier: TierId, points: number): Promise<void> {
    await this.db.runAnswer.updateMany({
      where: { runId, position, tier: CLAIMED },
      data: { tier, points },
    });
  }

  async release(runId: string, position: number): Promise<void> {
    await this.db.runAnswer.updateMany({
      where: { runId, position, tier: CLAIMED },
      data: { tier: null, canonicalId: null, submittedAt: null },
    });
  }

  async timeout(runId: string, positions: number[]): Promise<void> {
    await this.db.runAnswer.updateMany({
      where: {
        runId,
        position: { in: positions },
        OR: [{ tier: null }, { tier: CLAIMED }],
      },
      data: { tier: 'timeout', points: 0, canonicalId: null },
    });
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

  async addFeedback(dailySetId: string, rating: number): Promise<void> {
    await this.db.feedback.create({ data: { dailySetId, rating } });
  }

  async addSuggestion(playerId: string, text: string): Promise<void> {
    await this.db.suggestion.create({ data: { playerId, text } });
  }

  async loadCounts(dailySetId: string, position: number): Promise<Map<string, number>> {
    const rows = await this.db.answerCount.findMany({
      where: { dailySetId, position },
      select: { canonicalId: true, count: true },
    });
    return new Map(rows.map((r) => [r.canonicalId, r.count]));
  }

  async loadScores(dailySetId: string): Promise<Map<string, number>> {
    const runs = await this.db.run.findMany({
      where: { dailySetId, mode: 'DAILY', finishedAt: { not: null } },
      select: { id: true, score: true },
    });
    return new Map(runs.map((r) => [r.id, r.score]));
  }

  async saveCounts(dailySetId: string, position: number, counts: Map<string, number>) {
    if (counts.size === 0) return;
    const ids = [...counts.keys()];
    const values = ids.map((id) => counts.get(id)!);
    // GREATEST: a stale writer (e.g. after a Redis reset) never lowers a stored count.
    await this.db.$executeRaw`
      INSERT INTO "AnswerCount" ("dailySetId", "position", "canonicalId", "count")
      SELECT ${dailySetId}, ${position}, id, n
      FROM unnest(${ids}::text[], ${values}::int[]) AS t(id, n)
      ON CONFLICT ("dailySetId", "position", "canonicalId")
      DO UPDATE SET "count" = GREATEST("AnswerCount"."count", EXCLUDED."count")`;
  }

  async saveRejects(rows: RejectCount[]): Promise<void> {
    if (rows.length === 0) return;
    // One statement per batch; an existing verdict (e.g. INVALID set by an admin) is kept.
    await this.db.$executeRaw`
      INSERT INTO "RejectedAnswer" ("promptId", "key", "verdict", "source", "count")
      SELECT p, k, 'UNCERTAIN'::"Validity", 'SYSTEM'::"AnswerSource", n
      FROM unnest(
        ${rows.map((r) => r.promptId)}::text[],
        ${rows.map((r) => r.key)}::text[],
        ${rows.map((r) => r.count)}::int[]
      ) AS t(p, k, n)
      ON CONFLICT ("promptId", "key")
      DO UPDATE SET "count" = "RejectedAnswer"."count" + EXCLUDED."count"`;
  }
}
