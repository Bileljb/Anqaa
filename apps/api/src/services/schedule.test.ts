import { describe, expect, it } from 'vitest';
import { DAY_MIX, pickDay, planSchedule, shortfall, type SchedulablePrompt } from './schedule';

let nextId = 1;
function p(difficulty: number, category: string): SchedulablePrompt {
  const id = `p${nextId++}`;
  return { id, slug: id, category, difficulty };
}

/** One valid day: 7 prompts with distinct categories prefixed by `tag`. */
function day(tag: string): SchedulablePrompt[] {
  return DAY_MIX.map((d, i) => p(d, `${tag}${i}`));
}

describe('pickDay', () => {
  it('returns the mix in position order', () => {
    const picked = pickDay([...day('a')].reverse());
    expect(picked?.map((x) => x.difficulty)).toEqual([...DAY_MIX]);
  });

  it('never repeats a category', () => {
    // The first two easy prompts share a category; a third one must be used instead.
    const pool = [p(1, 'food'), p(1, 'food'), p(1, 'geo'), ...day('x').slice(2)];
    const picked = pickDay(pool)!;
    expect(new Set(picked.map((x) => x.category)).size).toBe(7);
    expect(picked.slice(0, 2).map((x) => x.category)).toEqual(['food', 'geo']);
  });

  it('backtracks when a greedy pick blocks another difficulty', () => {
    // Easy could take "sport" first, but hard needs it.
    const pool = [
      p(1, 'sport'),
      p(1, 'food'),
      p(1, 'geo'),
      p(2, 'm1'),
      p(2, 'm2'),
      p(2, 'm3'),
      p(3, 'sport'),
      p(3, 'animals'),
    ];
    const picked = pickDay(pool)!;
    expect(picked.map((x) => x.category)).toEqual([
      'food',
      'geo',
      'm1',
      'm2',
      'm3',
      'sport',
      'animals',
    ]);
  });

  it('prefers earlier pool entries', () => {
    const pool = [...day('a'), ...day('b')];
    expect(pickDay(pool)).toEqual(pool.slice(0, 7));
  });

  it('returns null when the mix cannot be met', () => {
    expect(pickDay(day('a').slice(0, 6))).toBeNull();
    expect(pickDay(DAY_MIX.map((d) => p(d, 'same')))).toBeNull();
  });

  it('fails fast on a large infeasible pool', () => {
    const pool = [
      ...Array.from({ length: 300 }, (_, i) => p(1, `e${i}`)),
      ...Array.from({ length: 300 }, (_, i) => p(2, `m${i}`)),
      p(3, 'only-one'),
    ];
    expect(pickDay(pool)).toBeNull();
  });
});

describe('planSchedule', () => {
  it('fills each date with distinct prompts', () => {
    const pool = [...day('a'), ...day('b'), ...day('c')];
    const { days, unfilled } = planSchedule(['2026-12-08', '2026-12-09', '2026-12-10'], pool);
    expect(unfilled).toEqual([]);
    const ids = days.flatMap((d) => d.prompts.map((x) => x.id));
    expect(new Set(ids).size).toBe(21);
  });

  it('reports the dates it could not fill', () => {
    const { days, unfilled } = planSchedule(['d1', 'd2', 'd3'], day('a'));
    expect(days.map((d) => d.date)).toEqual(['d1']);
    expect(unfilled).toEqual(['d2', 'd3']);
  });
});

describe('shortfall', () => {
  it('names the missing difficulty', () => {
    expect(shortfall(day('a').slice(0, 5))).toBe('difficulty 3: 0 categories available, 2 needed');
  });

  it('falls back to the category-overlap reason', () => {
    expect(shortfall([...day('a').slice(0, 5), p(3, 'a0'), p(3, 'a1')])).toMatch(/overlap/);
  });
});
