import { parseHistory, recordScore, type ScoreHistory } from '@anqa/shared';

const STORAGE_KEY = 'anqa.history';

export function loadHistory(): ScoreHistory {
  try {
    return parseHistory(JSON.parse(localStorage.getItem(STORAGE_KEY) ?? '{}'));
  } catch {
    return {};
  }
}

/** Records today's final score and returns the updated history (in memory only when storage is blocked). */
export function saveScore(dayNumber: number, score: number): ScoreHistory {
  const next = recordScore(loadHistory(), dayNumber, score);
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
  } catch {
    // Private mode or storage full: stats still show for this visit.
  }
  return next;
}
