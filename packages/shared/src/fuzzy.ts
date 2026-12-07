/** Typo correction for match keys (PROJECT_SPEC §8.2 step 3). */

/** Levenshtein distance over code points, stopping early once `max` is exceeded. */
export function levenshtein(a: string, b: string, max = Infinity): number {
  const s = [...a];
  const t = [...b];
  if (Math.abs(s.length - t.length) > max) return max + 1;
  let prev = Array.from({ length: t.length + 1 }, (_, j) => j);
  for (let i = 1; i <= s.length; i++) {
    const curr = [i];
    let rowMin = i;
    for (let j = 1; j <= t.length; j++) {
      const cost = s[i - 1] === t[j - 1] ? 0 : 1;
      const v = Math.min(prev[j]! + 1, curr[j - 1]! + 1, prev[j - 1]! + cost);
      curr.push(v);
      if (v < rowMin) rowMin = v;
    }
    if (rowMin > max) return max + 1;
    prev = curr;
  }
  return prev[t.length]!;
}

/** Allowed edit distance for a key: 0 below 4 letters, 1 for 4–6, 2 for 7+. */
export function maxTypoDistance(key: string): number {
  const len = [...key].length;
  if (len < 4) return 0;
  return len <= 6 ? 1 : 2;
}

/**
 * Closest candidate within the allowed distance (exact matches excluded), or undefined.
 * Ties go to the candidate listed first, so callers should pass candidates most-popular first.
 */
export function findCorrection<T extends { key: string }>(
  key: string,
  candidates: readonly T[],
): T | undefined {
  const limit = maxTypoDistance(key);
  if (limit === 0) return undefined;
  let best: T | undefined;
  let bestDistance = limit + 1;
  for (const c of candidates) {
    if (c.key === key || maxTypoDistance(c.key) === 0) continue;
    const d = levenshtein(key, c.key, limit);
    if (d < bestDistance) {
      best = c;
      bestDistance = d;
    }
  }
  return best;
}
