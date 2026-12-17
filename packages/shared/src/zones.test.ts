import { describe, expect, it } from 'vitest';
import { MAX_ALTITUDE } from './tiers.config';
import { ZONE_BLEND_M, ZONE_IDS, zoneAt, zoneCrossed, zoneWeights } from './zones';

describe('zoneAt', () => {
  it.each([
    [0, 'clouds', 0],
    [1499, 'clouds', 1499 / 1500],
    [1500, 'heights', 0],
    [3499, 'heights', 1999 / 2000],
    [3500, 'stars', 0],
    [5499, 'stars', 1999 / 2000],
    [5500, 'throne', 0],
    [7000, 'throne', 1],
  ] as const)('%i m is %s with progress %f', (m, id, progress) => {
    const z = zoneAt(m);
    expect(z.id).toBe(id);
    expect(z.progress).toBeCloseTo(progress, 10);
  });

  it('clamps outside 0–7000 m', () => {
    expect(MAX_ALTITUDE).toBe(7000);
    expect(zoneAt(-10)).toMatchObject({ id: 'clouds', progress: 0 });
    expect(zoneAt(9000)).toMatchObject({ id: 'throne', progress: 1 });
  });
});

describe('zoneWeights', () => {
  const sum = (w: Record<string, number>) => Object.values(w).reduce((a, b) => a + b, 0);

  it('is all one zone away from borders and always sums to 1', () => {
    expect(zoneWeights(500)).toEqual({ clouds: 1, heights: 0, stars: 0, throne: 0 });
    expect(zoneWeights(4500).stars).toBe(1);
    for (let m = 0; m <= 7000; m += 10) expect(sum(zoneWeights(m))).toBeCloseTo(1, 10);
  });

  it('blends evenly at a border and changes smoothly across it (no cuts)', () => {
    expect(zoneWeights(1500).clouds).toBeCloseTo(0.5);
    expect(zoneWeights(1500).heights).toBeCloseTo(0.5);
    expect(zoneWeights(1500 - ZONE_BLEND_M).clouds).toBeCloseTo(1);
    expect(zoneWeights(1500 + ZONE_BLEND_M).heights).toBeCloseTo(1);
    for (let m = 1; m <= 7000; m++) {
      const [a, b] = [zoneWeights(m - 1), zoneWeights(m)];
      for (const id of ZONE_IDS) expect(Math.abs(a[id] - b[id])).toBeLessThan(0.01);
    }
  });
});

describe('zoneCrossed', () => {
  it('returns the highest zone entered, or null', () => {
    expect(zoneCrossed(1400, 1500)).toBe('heights');
    expect(zoneCrossed(1000, 6000)).toBe('throne');
    expect(zoneCrossed(1500, 3400)).toBeNull();
    expect(zoneCrossed(3600, 3500)).toBeNull();
  });
});
