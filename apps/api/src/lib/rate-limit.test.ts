import { describe, expect, it } from 'vitest';
import { MemoryRateLimiter } from './rate-limit';

describe('MemoryRateLimiter', () => {
  it('allows up to the limit, then asks to wait until the window ends', () => {
    let now = 0;
    const l = new MemoryRateLimiter(() => now);
    expect([1, 2, 3].map(() => l.hit('k', 3, 10_000))).toEqual([0, 0, 0]);
    now = 2500;
    expect(l.hit('k', 3, 10_000)).toBe(8);
    now = 10_000;
    expect(l.hit('k', 3, 10_000)).toBe(0);
  });

  it('counts keys separately', () => {
    const l = new MemoryRateLimiter(() => 0);
    expect(l.hit('a', 1, 1000)).toBe(0);
    expect(l.hit('b', 1, 1000)).toBe(0);
    expect(l.hit('a', 1, 1000)).toBe(1);
  });

  it('stays bounded under a flood of distinct keys', () => {
    let now = 0;
    const l = new MemoryRateLimiter(() => now, 100);
    for (let i = 0; i < 1000; i++) {
      now = i;
      l.hit(`k${i}`, 5, 50);
    }
    expect(l.size).toBeLessThanOrEqual(100);
  });
});
