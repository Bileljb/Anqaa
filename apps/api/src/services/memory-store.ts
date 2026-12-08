import { randomUUID } from 'node:crypto';
import type { SeedPrompt } from '@anqa/content';
import { dayNumberFor, type TierId } from '@anqa/shared';
import { toSeedRows } from '../db/seed-data';
import type {
  AcceptInput,
  DayContent,
  GameStore,
  PromptCounts,
  PromptContent,
  RunState,
} from './store';

/** Day content built from seed prompts, as `db:seed` + `admin schedule` would store it. */
export function dayFromSeeds(
  date: string,
  epochDay: string,
  prompts: readonly SeedPrompt[],
): DayContent {
  return {
    dailySetId: `set-${date}`,
    date,
    dayNumber: dayNumberFor(date, epochDay),
    prompts: prompts.map((p, i): PromptContent => {
      const row = toSeedRows(p);
      const aliases = new Map<string, string>();
      const answers = row.answers.map((a, j) => {
        const id = `${row.slug}-${j}`;
        for (const key of a.aliasKeys) aliases.set(key, id);
        return { id, display: a.display, key: a.matchKey, priorShare: a.priorShare };
      });
      return {
        position: i + 1,
        promptId: row.slug,
        textAr: row.textAr,
        letterRule: row.letterRule,
        answers,
        aliases,
      };
    }),
  };
}

/** In-memory GameStore for tests. `days` maps a date to its set; dates without one have no set. */
export class MemoryStore implements GameStore {
  private readonly runs = new Map<string, RunState>();
  private readonly counters = new Map<string, Map<string, number>>();

  constructor(private readonly days: (date: string) => DayContent | null) {}

  async loadDay(date: string): Promise<DayContent | null> {
    return this.days(date);
  }

  async startRun(playerId: string, dailySetId: string, positions: number): Promise<RunState> {
    for (const run of this.runs.values())
      if (run.playerId === playerId && run.dailySetId === dailySetId) return clone(run);
    const run: RunState = {
      id: randomUUID(),
      playerId,
      dailySetId,
      finishedAt: null,
      score: 0,
      slots: Array.from({ length: positions }, (_, i) => ({
        position: i + 1,
        shownAt: null,
        tier: null,
        canonicalId: null,
        points: 0,
      })),
    };
    this.runs.set(run.id, run);
    return clone(run);
  }

  async getRun(runId: string, _positions: number): Promise<RunState | null> {
    const run = this.runs.get(runId);
    return run ? clone(run) : null;
  }

  async markShown(runId: string, position: number, at: Date): Promise<Date> {
    const slot = this.slot(runId, position);
    slot.shownAt ??= at;
    return slot.shownAt;
  }

  async accept(
    input: AcceptInput,
    score: (count: number, total: number) => { tier: TierId; points: number },
  ) {
    const slot = this.slot(input.runId, input.position);
    if (slot.tier !== null || slot.shownAt === null || slot.shownAt < input.shownAfter) return null;
    const run = this.runs.get(input.runId)!;
    const counter = this.counter(run.dailySetId, input.position);
    const count = (counter.get(input.canonicalId) ?? 0) + 1;
    counter.set(input.canonicalId, count);
    const total = [...counter.values()].reduce((a, b) => a + b, 0);
    const result = score(count, total);
    Object.assign(slot, { ...result, canonicalId: input.canonicalId });
    return { ...result, count };
  }

  async timeout(runId: string, positions: number[]): Promise<void> {
    for (const p of positions) {
      const slot = this.slot(runId, p);
      if (slot.tier === null) Object.assign(slot, { tier: 'timeout', points: 0 });
    }
  }

  async counts(dailySetId: string, position: number): Promise<PromptCounts> {
    const byCanonical = new Map(this.counter(dailySetId, position));
    return { byCanonical, total: [...byCanonical.values()].reduce((a, b) => a + b, 0) };
  }

  async finishRun(runId: string, score: number, at: Date): Promise<number> {
    const run = this.runs.get(runId)!;
    if (run.finishedAt === null) Object.assign(run, { finishedAt: at, score });
    return run.score;
  }

  async finishedScores(dailySetId: string): Promise<number[]> {
    return [...this.runs.values()]
      .filter((r) => r.dailySetId === dailySetId && r.finishedAt !== null)
      .map((r) => r.score);
  }

  private slot(runId: string, position: number) {
    const slot = this.runs.get(runId)?.slots[position - 1];
    if (!slot) throw new Error(`no slot ${runId}/${position}`);
    return slot;
  }

  private counter(dailySetId: string, position: number): Map<string, number> {
    const key = `${dailySetId}:${position}`;
    let c = this.counters.get(key);
    if (!c) this.counters.set(key, (c = new Map()));
    return c;
  }
}

function clone(run: RunState): RunState {
  return { ...run, slots: run.slots.map((s) => ({ ...s })) };
}
