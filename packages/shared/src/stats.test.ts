import { describe, expect, it } from 'vitest';
import { parseHistory, recordScore, summarize } from './stats';
import { MAX_SCORE } from './tiers.config';

describe('parseHistory', () => {
  it('keeps valid entries and drops the rest', () => {
    expect(
      parseHistory({
        1: 120,
        2: 'x',
        0: 50,
        '-3': 10,
        4.5: 10,
        5: -1,
        6: MAX_SCORE + 1,
        7: 1.5,
        8: 0,
      }),
    ).toEqual({ 1: 120, 8: 0 });
  });

  it('returns an empty history for non-objects', () => {
    for (const raw of [null, undefined, 42, 'str', [1, 2]]) expect(parseHistory(raw)).toEqual({});
  });
});

describe('recordScore', () => {
  it('does not mutate and is idempotent', () => {
    const h = { 3: 100 };
    const once = recordScore(h, 4, 200);
    expect(h).toEqual({ 3: 100 });
    expect(recordScore(once, 4, 200)).toEqual(once);
  });
});

describe('summarize', () => {
  it('is all zeros for a new player', () => {
    expect(summarize({}, 10)).toEqual({ played: 0, average: 0, best: 0, streak: 0, maxStreak: 0 });
  });

  it('counts played, rounded average and best', () => {
    expect(summarize({ 1: 100, 2: 201, 9: 300 }, 9)).toMatchObject({
      played: 3,
      average: 200,
      best: 300,
    });
  });

  it('counts the current streak up to today', () => {
    expect(summarize({ 5: 1, 7: 1, 8: 1, 9: 1 }, 9)).toMatchObject({ streak: 3, maxStreak: 3 });
  });

  it('keeps yesterday’s streak alive until today is over', () => {
    expect(summarize({ 7: 1, 8: 1 }, 9).streak).toBe(2);
  });

  it('breaks the streak after a missed day but keeps the longest one', () => {
    expect(summarize({ 1: 1, 2: 1, 3: 1, 4: 1, 7: 1 }, 9)).toMatchObject({
      streak: 0,
      maxStreak: 4,
    });
  });
});
