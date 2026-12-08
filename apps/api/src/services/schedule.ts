/**
 * Daily-set planning (PROJECT_SPEC §10.1, §10.3 step 4). Pure: the admin CLI loads the
 * APPROVED pool and writes the result.
 */

export interface SchedulablePrompt {
  id: string;
  slug: string;
  category: string;
  difficulty: number;
}

/** Difficulty of each position 1..7 (§10.1: 2 easy, 3 medium, 2 narrow), easiest first. */
export const DAY_MIX = [1, 1, 2, 2, 2, 3, 3] as const;

/** Look-ahead the scheduler must cover, today included (§10.3 step 4). */
export const LOOKAHEAD_DAYS = 14;

/** Upper bound on search steps per day; the slot order makes real pools finish far below it. */
const MAX_STEPS = 200_000;

/**
 * Picks one day's prompts in position order: the §10.1 mix with no category twice, or null.
 * Earlier pool entries are preferred, so the pool order (oldest approval first) decides ties.
 */
export function pickDay(pool: readonly SchedulablePrompt[]): SchedulablePrompt[] | null {
  const need = new Map<number, number>();
  for (const d of DAY_MIX) need.set(d, (need.get(d) ?? 0) + 1);

  // Within one difficulty only the first prompt of each category matters for feasibility.
  const options = new Map<number, SchedulablePrompt[]>();
  for (const p of pool) {
    const list = options.get(p.difficulty) ?? [];
    if (!list.some((q) => q.category === p.category)) list.push(p);
    options.set(p.difficulty, list);
  }
  // Fill the scarcest difficulty first so dead ends show up early.
  const order = [...need.keys()].sort(
    (a, b) => (options.get(a)?.length ?? 0) - (options.get(b)?.length ?? 0),
  );

  const chosen = new Map<number, SchedulablePrompt[]>();
  const usedCategories = new Set<string>();
  let steps = 0;

  // Chooses `left` more prompts of difficulty order[i], from index `from` on (combinations, not permutations).
  const search = (i: number, left: number, from: number): boolean => {
    if (++steps > MAX_STEPS) return false;
    if (i === order.length) return true;
    const d = order[i]!;
    if (left === 0) return search(i + 1, need.get(order[i + 1]!) ?? 0, 0);
    const list = options.get(d) ?? [];
    for (let k = from; k <= list.length - left; k++) {
      const p = list[k]!;
      if (usedCategories.has(p.category)) continue;
      usedCategories.add(p.category);
      chosen.set(d, [...(chosen.get(d) ?? []), p]);
      if (search(i, left - 1, k + 1)) return true;
      chosen.set(d, chosen.get(d)!.slice(0, -1));
      usedCategories.delete(p.category);
    }
    return false;
  };

  if (!search(0, need.get(order[0]!) ?? 0, 0)) return null;
  const cursor = new Map<number, number>();
  return DAY_MIX.map((d) => {
    const k = cursor.get(d) ?? 0;
    cursor.set(d, k + 1);
    return chosen.get(d)![k]!;
  });
}

export interface DayPlan {
  date: string;
  prompts: SchedulablePrompt[];
}

/**
 * Fills `dates` in order from `pool`, never using a prompt twice. Stops at the first date that
 * cannot be filled (the pool only shrinks, so later dates are reported unfilled too).
 */
export function planSchedule(
  dates: readonly string[],
  pool: readonly SchedulablePrompt[],
): { days: DayPlan[]; unfilled: string[] } {
  let remaining = [...pool];
  const days: DayPlan[] = [];
  for (const [i, date] of dates.entries()) {
    const prompts = pickDay(remaining);
    if (!prompts) return { days, unfilled: dates.slice(i) };
    days.push({ date, prompts });
    const used = new Set(prompts.map((p) => p.id));
    remaining = remaining.filter((p) => !used.has(p.id));
  }
  return { days, unfilled: [] };
}

/** Why `pool` cannot fill one more day, for the CLI's failure message. */
export function shortfall(pool: readonly SchedulablePrompt[]): string {
  const parts: string[] = [];
  for (const d of new Set(DAY_MIX)) {
    const need = DAY_MIX.filter((x) => x === d).length;
    const categories = new Set(pool.filter((p) => p.difficulty === d).map((p) => p.category));
    if (categories.size < need)
      parts.push(`difficulty ${d}: ${categories.size} categories available, ${need} needed`);
  }
  return parts.length > 0
    ? parts.join('; ')
    : 'categories overlap across difficulties (no category may appear twice in a day)';
}
