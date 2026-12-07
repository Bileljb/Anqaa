import { HISTOGRAM_BINS, MAX_SCORE, TIER_POINTS, type TierId } from './tiers.config';

/** Tier of a prompt outcome; `timeout` scores 0. */
export type Outcome = TierId | 'timeout';

export function pointsFor(outcome: Outcome): number {
  return outcome === 'timeout' ? 0 : TIER_POINTS[outcome];
}

export function totalScore(outcomes: readonly Outcome[]): number {
  return outcomes.reduce((sum, o) => sum + pointsFor(o), 0);
}

/** Bin index in [0, bins) for a score in [0, maxScore]. */
export function binFor(score: number, bins = HISTOGRAM_BINS, maxScore = MAX_SCORE): number {
  const clamped = Math.min(Math.max(score, 0), maxScore);
  return Math.min(Math.floor((clamped / maxScore) * bins), bins - 1);
}

export function histogram(scores: readonly number[], bins = HISTOGRAM_BINS): number[] {
  const out = new Array<number>(bins).fill(0);
  for (const s of scores) out[binFor(s, bins)]! += 1;
  return out;
}

/**
 * "Better than X% of today's players": share of *other* scores strictly below `score`,
 * as an integer 0–100. `scores` includes the player's own score once.
 */
export function percentileBetterThan(score: number, scores: readonly number[]): number {
  const others = scores.length - 1;
  if (others <= 0) return 100;
  const below = scores.filter((s) => s < score).length;
  return Math.floor((below / others) * 100);
}
