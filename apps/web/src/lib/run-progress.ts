import { PROMPTS_PER_DAY, type Outcome } from '@anqa/shared';

/**
 * Outcomes of the current run's settled prompts, kept on the device so the HUD (score,
 * altitude, tier-colored progress) survives a reload mid-run. Unknown slots are `null`.
 */
const KEY = 'anqa:run';

export type RunProgress = (Outcome | null)[];

export const emptyProgress = (): RunProgress => Array.from({ length: PROMPTS_PER_DAY }, () => null);

export function loadProgress(runId: string): RunProgress {
  try {
    const saved = JSON.parse(localStorage.getItem(KEY) ?? 'null') as {
      runId?: string;
      outcomes?: RunProgress;
    } | null;
    if (saved?.runId === runId && saved.outcomes?.length === PROMPTS_PER_DAY) return saved.outcomes;
  } catch {
    // Unreadable or blocked storage: start from an empty HUD.
  }
  return emptyProgress();
}

export function saveProgress(runId: string, outcomes: RunProgress): void {
  try {
    localStorage.setItem(KEY, JSON.stringify({ runId, outcomes }));
  } catch {
    // Best effort only.
  }
}
