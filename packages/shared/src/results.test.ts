import { describe, expect, it } from 'vitest';
import { CURVE_MIN_SAMPLE, curvePaths, scoreX, showsCurve, smoothHistogram } from './results';
import { MAX_SCORE } from './tiers.config';

describe('smoothHistogram', () => {
  it('spreads a single bin to its neighbours and keeps the total', () => {
    expect(smoothHistogram([0, 4, 0])).toEqual([1, 2, 1]);
    expect(smoothHistogram([0, 0, 8, 0, 0]).reduce((a, b) => a + b)).toBe(8);
  });
});

describe('curvePaths', () => {
  const coords = (path: string) => [...path.matchAll(/-?\d+(\.\d+)?/g)].map((m) => Number(m[0]));

  it('stays inside the chart box', () => {
    const { line, area } = curvePaths([0, 1, 9, 3, 0, 0, 7, 0], 300, 100);
    const nums = coords(line);
    const xs = nums.filter((_, i) => i % 2 === 0);
    const ys = nums.filter((_, i) => i % 2 === 1);
    expect(Math.min(...xs)).toBeGreaterThanOrEqual(0);
    expect(Math.max(...xs)).toBeLessThanOrEqual(300);
    expect(Math.min(...ys)).toBeGreaterThanOrEqual(0);
    expect(Math.max(...ys)).toBeLessThanOrEqual(100);
    expect(area.endsWith('Z')).toBe(true);
  });

  it('touches the top at the tallest bin', () => {
    expect(coords(curvePaths([0, 0, 5, 0, 0], 100, 50).line)).toContain(0);
  });

  it('is a flat baseline with no runs', () => {
    const ys = coords(curvePaths(new Array(20).fill(0), 200, 80).line).filter(
      (_, i) => i % 2 === 1,
    );
    expect(new Set(ys)).toEqual(new Set([80]));
  });
});

describe('scoreX', () => {
  it('maps 0..MAX_SCORE onto the width and clamps', () => {
    expect(scoreX(0, 300)).toBe(0);
    expect(scoreX(MAX_SCORE, 300)).toBe(300);
    expect(scoreX(MAX_SCORE / 2, 300)).toBe(150);
    expect(scoreX(-5, 300)).toBe(0);
    expect(scoreX(MAX_SCORE + 50, 300)).toBe(300);
  });
});

describe('showsCurve', () => {
  it('waits for CURVE_MIN_SAMPLE finishers', () => {
    expect(CURVE_MIN_SAMPLE).toBe(30);
    expect(showsCurve(0)).toBe(false);
    expect(showsCurve(1)).toBe(false);
    expect(showsCurve(29)).toBe(false);
    expect(showsCurve(30)).toBe(true);
    expect(showsCurve(500)).toBe(true);
  });
});
