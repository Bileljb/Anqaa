/**
 * Persistence boundary of the game engine (V1.3). `PrismaStore` is the real one; `MemoryStore`
 * backs unit tests. Every write that settles a prompt is conditional, so concurrent or replayed
 * requests can never settle the same prompt twice.
 */
import type { TierId } from '@anqa/shared';

export interface Canonical {
  id: string;
  display: string;
  /** Normalized match key (§8.1). */
  key: string;
  priorShare?: number | undefined;
}

export interface PromptContent {
  position: number;
  promptId: string;
  textAr: string;
  letterRule: string | null;
  /** VALID answers only (§8.3.1). */
  answers: Canonical[];
  /** Normalized alias key → canonical id. */
  aliases: Map<string, string>;
}

export interface DayContent {
  dailySetId: string;
  date: string;
  dayNumber: number;
  prompts: PromptContent[];
}

export interface SlotState {
  position: number;
  shownAt: Date | null;
  /** Set when the prompt is settled: a tier id or "timeout". */
  tier: string | null;
  canonicalId: string | null;
  points: number;
}

export interface RunState {
  id: string;
  playerId: string;
  dailySetId: string;
  finishedAt: Date | null;
  score: number;
  slots: SlotState[];
}

export interface AcceptInput {
  runId: string;
  dailySetId: string;
  position: number;
  canonicalId: string;
  rawInput: string;
  at: Date;
  /** Latest `shownAt` that still counts: the answer is refused if the prompt was shown earlier. */
  shownAfter: Date;
}

/** Live counts for one prompt of one set. */
export interface PromptCounts {
  byCanonical: Map<string, number>;
  total: number;
}

export interface GameStore {
  /** The set scheduled for `date` (YYYY-MM-DD), or null. */
  loadDay(date: string): Promise<DayContent | null>;
  /** Returns the player's run for the set, creating it (and the player) on first call. */
  startRun(playerId: string, dailySetId: string, positions: number): Promise<RunState>;
  /** The run with one slot per position 1..`positions`, or null. */
  getRun(runId: string, positions: number): Promise<RunState | null>;
  /** Sets `shownAt` to `at` unless already set; returns the stored value. */
  markShown(runId: string, position: number, at: Date): Promise<Date>;
  /**
   * Settles an open, in-time prompt with an accepted answer: increments the answer's count, then
   * calls `score(count, total)` with the new counts to fix the tier. Returns null (and changes
   * nothing) if the prompt was already settled or its deadline has passed.
   */
  accept(
    input: AcceptInput,
    score: (count: number, total: number) => { tier: TierId; points: number },
  ): Promise<{ tier: TierId; points: number; count: number } | null>;
  /** Settles every listed open prompt as a timeout (0 points). */
  timeout(runId: string, positions: number[], at: Date): Promise<void>;
  counts(dailySetId: string, position: number): Promise<PromptCounts>;
  /** Sets the final score once; returns the stored score. */
  finishRun(runId: string, score: number, at: Date): Promise<number>;
  finishedScores(dailySetId: string): Promise<number[]>;
}
