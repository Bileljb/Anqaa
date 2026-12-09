import { MAX_SCORE } from './tiers.config';

/** Final daily score by day number, as kept on the player's device (V1.6; synced in V2.1). */
export type ScoreHistory = Record<number, number>;

export interface PlayerStats {
  played: number;
  /** Rounded mean score; 0 when nothing is played. */
  average: number;
  best: number;
  /** Consecutive days played up to today (or up to yesterday, while today is still open). */
  streak: number;
  maxStreak: number;
}

/** Keeps only well-formed entries, so a corrupted or tampered store cannot break the page. */
export function parseHistory(raw: unknown): ScoreHistory {
  const out: ScoreHistory = {};
  if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) return out;
  for (const [k, v] of Object.entries(raw)) {
    const day = Number(k);
    if (!Number.isInteger(day) || day < 1) continue;
    if (typeof v !== 'number' || !Number.isInteger(v) || v < 0 || v > MAX_SCORE) continue;
    out[day] = v;
  }
  return out;
}

/** Same history with `dayNumber`'s final score; recording it again is a no-op. */
export function recordScore(history: ScoreHistory, dayNumber: number, score: number): ScoreHistory {
  return { ...history, [dayNumber]: score };
}

export function summarize(history: ScoreHistory, today: number): PlayerStats {
  const days = Object.keys(history)
    .map(Number)
    .sort((a, b) => a - b);
  const scores = days.map((d) => history[d]!);
  const played = days.length;

  let maxStreak = 0;
  let run = 0;
  days.forEach((d, i) => {
    run = i > 0 && d === days[i - 1]! + 1 ? run + 1 : 1;
    maxStreak = Math.max(maxStreak, run);
  });

  const playedDays = new Set(days);
  let streak = 0;
  for (let d = playedDays.has(today) ? today : today - 1; playedDays.has(d); d--) streak++;

  return {
    played,
    average: played ? Math.round(scores.reduce((a, b) => a + b, 0) / played) : 0,
    best: played ? Math.max(...scores) : 0,
    streak,
    maxStreak,
  };
}
