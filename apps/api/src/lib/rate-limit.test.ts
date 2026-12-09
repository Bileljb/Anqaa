import { describe, expect, it } from 'vitest';
import { MemoryRateLimiter, rateLimit } from './rate-limit';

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

describe('exempt IPs', () => {
  it('never limits an exempt address', () => {
    const limiter = new MemoryRateLimiter(() => 0, 100, ['10.0.0.9']);
    const mw = rateLimit(limiter, { name: 't', limit: 1, windowMs: 1000, key: (r) => r.ip });
    const run = (ip: string) => {
      let status = 200;
      const res = {
        set: () => res,
        status: (s: number) => ((status = s), res),
        json: () => res,
      };
      mw({ ip } as never, res as never, () => {});
      return status;
    };
    expect([run('10.0.0.9'), run('10.0.0.9'), run('10.0.0.9')]).toEqual([200, 200, 200]);
    expect([run('10.0.0.1'), run('10.0.0.1')]).toEqual([200, 429]);
  });
});
