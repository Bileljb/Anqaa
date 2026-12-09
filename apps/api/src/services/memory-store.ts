import { randomUUID } from 'node:crypto';
import type { SeedPrompt } from '@anqa/content';
import { dayNumberFor, type TierId } from '@anqa/shared';
import { toSeedRows } from '../db/seed-data';
import type { ClaimInput, DayContent, GameStore, PromptContent, RunState } from './store';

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
        invalid: new Set<string>(),
      };
    }),
  };
}

/** In-memory GameStore for tests. `days` maps a date to its set; dates without one have no set. */
export class MemoryStore implements GameStore {
  private readonly runs = new Map<string, RunState>();
  /** Prompts claimed by an answer in flight, as `runId|position`. */
  private readonly claimed = new Set<string>();
  readonly feedback: { dailySetId: string; rating: number }[] = [];
  readonly suggestions: { playerId: string; text: string }[] = [];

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

  async claim(input: ClaimInput): Promise<boolean> {
    const slot = this.slot(input.runId, input.position);
    const key = `${input.runId}|${input.position}`;
    if (slot.tier !== null || this.claimed.has(key)) return false;
    if (slot.shownAt === null || slot.shownAt < input.shownAfter) return false;
    this.claimed.add(key);
    slot.canonicalId = input.canonicalId;
    return true;
  }

  async settle(runId: string, position: number, tier: TierId, points: number): Promise<void> {
    this.claimed.delete(`${runId}|${position}`);
    Object.assign(this.slot(runId, position), { tier, points });
  }

  async release(runId: string, position: number): Promise<void> {
    this.claimed.delete(`${runId}|${position}`);
    this.slot(runId, position).canonicalId = null;
  }

  async timeout(runId: string, positions: number[]): Promise<void> {
    for (const p of positions) {
      const slot = this.slot(runId, p);
      this.claimed.delete(`${runId}|${p}`);
      if (slot.tier === null)
        Object.assign(slot, { tier: 'timeout', points: 0, canonicalId: null });
    }
  }

  async finishRun(runId: string, score: number, at: Date): Promise<number> {
    const run = this.runs.get(runId)!;
    if (run.finishedAt === null) Object.assign(run, { finishedAt: at, score });
    return run.score;
  }

  async addFeedback(dailySetId: string, rating: number): Promise<void> {
    this.feedback.push({ dailySetId, rating });
  }

  async addSuggestion(playerId: string, text: string): Promise<void> {
    this.suggestions.push({ playerId, text });
  }

  private slot(runId: string, position: number) {
    const slot = this.runs.get(runId)?.slots[position - 1];
    if (!slot) throw new Error(`no slot ${runId}/${position}`);
    return slot;
  }
}

function clone(run: RunState): RunState {
  return { ...run, slots: run.slots.map((s) => ({ ...s })) };
}
