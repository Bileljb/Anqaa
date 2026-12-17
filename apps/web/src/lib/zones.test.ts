import { describe, expect, it } from 'vitest';
import { zoneForAltitude } from './zones';

describe('zoneForAltitude', () => {
  it.each([
    [0, 'clouds', 'السحب', 0],
    [1499, 'clouds', 'السحب', 1499 / 1500],
    [1500, 'heights', 'الأعالي', 0],
    [3499, 'heights', 'الأعالي', 1999 / 2000],
    [3500, 'stars', 'النجوم', 0],
    [5499, 'stars', 'النجوم', 1999 / 2000],
    [5500, 'throne', 'عرش العنقاء', 0],
    [7000, 'throne', 'عرش العنقاء', 1],
  ] as const)('%i m → %s «%s»', (m, id, name, progress) => {
    const z = zoneForAltitude(m);
    expect(z.id).toBe(id);
    expect(z.name).toBe(name);
    expect(z.progress).toBeCloseTo(progress, 10);
  });
});
