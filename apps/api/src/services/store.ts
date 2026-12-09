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
  /** Keys an admin marked INVALID (§8.3.1); answered with «غير صالح» instead of «غير معروف». */
  invalid: Set<string>;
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

export interface ClaimInput {
  runId: string;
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
   * Claims an open, in-time prompt for an accepted answer. Only one request can claim a prompt;
   * false when it is already settled or claimed, or its deadline has passed. A claimed prompt
   * must then be settled, or released if counting fails.
   */
  claim(input: ClaimInput): Promise<boolean>;
  settle(runId: string, position: number, tier: TierId, points: number): Promise<void>;
  /** Undoes a claim so the player can retry. */
  release(runId: string, position: number): Promise<void>;
  /** Settles every listed open (or stuck claimed) prompt as a timeout (0 points). */
  timeout(runId: string, positions: number[], at: Date): Promise<void>;
  /** Sets the final score once; returns the stored score. */
  finishRun(runId: string, score: number, at: Date): Promise<number>;
  /** Stores a 1–5 rating of the set (§3.3). */
  addFeedback(dailySetId: string, rating: number): Promise<void>;
  /** Stores a player's prompt idea for the admin review queue (§10). */
  addSuggestion(playerId: string, text: string): Promise<void>;
}
