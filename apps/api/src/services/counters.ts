/**
 * Live answer counts and score distribution (PROJECT_SPEC §8.5, §8.6). `RedisCounters` is the
 * real one; `MemoryCounters` backs unit tests. Postgres keeps the durable copy (`DurableCounts`).
 */
import { binFor, HISTOGRAM_BINS } from '@anqa/shared';
import type { PromptCounts } from './store';

export interface ScoreStats {
  /** Finished runs, the player's own included. */
  sample: number;
  /** Other finished runs with a strictly lower score. */
  below: number;
  histogram: number[];
}

export interface Counters {
  /** Adds one accepted answer; returns the answer's count and the prompt's total after it. */
  increment(
    dailySetId: string,
    position: number,
    canonicalId: string,
  ): Promise<{ count: number; total: number }>;
  counts(dailySetId: string, position: number): Promise<PromptCounts>;
  /** Records a finished run's score; a second call for the same run changes nothing. */
  addScore(dailySetId: string, runId: string, score: number): Promise<void>;
  scoreStats(dailySetId: string, score: number): Promise<ScoreStats>;
}

/** Postgres side of the counters: where they are rebuilt from and flushed to. */
export interface DurableCounts {
  loadCounts(dailySetId: string, position: number): Promise<Map<string, number>>;
  /** Final scores of the set's finished daily runs, by run id. */
  loadScores(dailySetId: string): Promise<Map<string, number>>;
  /** Stores absolute counts; never lowers a stored count. */
  saveCounts(dailySetId: string, position: number, counts: Map<string, number>): Promise<void>;
}

/** "Better than X%" from score stats, as an integer 0–100 (same rule as percentileBetterThan). */
export function percentileFrom(stats: ScoreStats): number {
  const others = stats.sample - 1;
  return others <= 0 ? 100 : Math.floor((stats.below / others) * 100);
}

export class MemoryCounters implements Counters {
  private readonly cnt = new Map<string, Map<string, number>>();
  private readonly scores = new Map<string, Map<string, number>>();

  async increment(dailySetId: string, position: number, canonicalId: string) {
    const c = this.prompt(dailySetId, position);
    const count = (c.get(canonicalId) ?? 0) + 1;
    c.set(canonicalId, count);
    return { count, total: sum(c) };
  }

  async counts(dailySetId: string, position: number): Promise<PromptCounts> {
    const byCanonical = new Map(this.prompt(dailySetId, position));
    return { byCanonical, total: sum(byCanonical) };
  }

  async addScore(dailySetId: string, runId: string, score: number): Promise<void> {
    let s = this.scores.get(dailySetId);
    if (!s) this.scores.set(dailySetId, (s = new Map()));
    if (!s.has(runId)) s.set(runId, score);
  }

  async scoreStats(dailySetId: string, score: number): Promise<ScoreStats> {
    const all = [...(this.scores.get(dailySetId)?.values() ?? [])];
    const histogram = new Array<number>(HISTOGRAM_BINS).fill(0);
    for (const s of all) histogram[binFor(s)]! += 1;
    return { sample: all.length, below: all.filter((s) => s < score).length, histogram };
  }

  private prompt(dailySetId: string, position: number): Map<string, number> {
    const key = `${dailySetId}:${position}`;
    let c = this.cnt.get(key);
    if (!c) this.cnt.set(key, (c = new Map()));
    return c;
  }
}

function sum(m: Map<string, number>): number {
  let t = 0;
  for (const v of m.values()) t += v;
  return t;
}
