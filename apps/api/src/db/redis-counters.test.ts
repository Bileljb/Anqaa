/**
 * RedisCounters against a real Redis (Upstash). Runs only when REDIS_URL is set; CI skips it.
 * Keys live under a random `test:<tag>:` prefix and are deleted afterwards. Postgres is replaced
 * by an in-memory DurableCounts so only the Redis logic is under test.
 */
import { randomUUID } from 'node:crypto';
import { Redis } from 'ioredis';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { loadEnvFiles } from '../env';
import type { DurableCounts } from '../services/counters';
import { RedisCounters } from './redis-counters';

loadEnvFiles();
const url = process.env['REDIS_URL'];

class FakeDurable implements DurableCounts {
  counts = new Map<string, Map<string, number>>();
  scores = new Map<string, number>();
  async loadCounts(set: string, pos: number) {
    return new Map(this.counts.get(`${set}:${pos}`) ?? []);
  }
  async loadScores() {
    return new Map(this.scores);
  }
  async saveCounts(set: string, pos: number, counts: Map<string, number>) {
    this.counts.set(`${set}:${pos}`, new Map(counts));
  }
}

describe.skipIf(!url)('RedisCounters (REDIS_URL)', { timeout: 30_000 }, () => {
  const prefix = `test:${randomUUID().slice(0, 8)}:`;
  let redis: Redis;
  let durable: FakeDurable;
  let counters: RedisCounters;

  beforeAll(() => {
    redis = new Redis(url!, { maxRetriesPerRequest: 2 });
  });

  afterAll(async () => {
    if (!redis) return;
    const keys = await redis.keys(`${prefix}*`);
    if (keys.length > 0) await redis.del(...keys);
    await redis.quit();
  });

  function fresh() {
    durable = new FakeDurable();
    counters = new RedisCounters(redis, durable, prefix);
  }

  it('increments, totals and reads counts', async () => {
    fresh();
    expect(await counters.increment('s1', 1, 'a')).toEqual({ count: 1, total: 1 });
    expect(await counters.increment('s1', 1, 'a')).toEqual({ count: 2, total: 2 });
    expect(await counters.increment('s1', 1, 'b')).toEqual({ count: 1, total: 3 });
    const c = await counters.counts('s1', 1);
    expect(c.total).toBe(3);
    expect(c.byCanonical).toEqual(
      new Map([
        ['a', 2],
        ['b', 1],
      ]),
    );
  });

  it('counts racing increments exactly once each', async () => {
    fresh();
    await Promise.all(Array.from({ length: 20 }, () => counters.increment('s2', 1, 'x')));
    expect((await counters.counts('s2', 1)).total).toBe(20);
  });

  it('flushes only changed prompts, and rebuilds from Postgres after a Redis reset', async () => {
    fresh();
    await counters.increment('s3', 2, 'a');
    await counters.increment('s3', 2, 'a');
    expect(await counters.flush()).toBe(1);
    expect(await counters.flush()).toBe(0);
    expect(await durable.loadCounts('s3', 2)).toEqual(new Map([['a', 2]]));

    // Simulate Redis losing the keys: the next increment continues from the durable counts.
    await redis.del(...(await redis.keys(`${prefix}*s3*`)));
    expect(await counters.increment('s3', 2, 'a')).toEqual({ count: 3, total: 3 });
  });

  it('records each run once and computes percentile inputs and histogram', async () => {
    fresh();
    durable.scores.set('old-run', 100);
    await counters.addScore('s4', 'run-1', 300);
    await counters.addScore('s4', 'run-1', 300);
    await counters.addScore('s4', 'run-2', 500);
    const stats = await counters.scoreStats('s4', 500);
    expect(stats.sample).toBe(3);
    expect(stats.below).toBe(2);
    expect(stats.histogram.reduce((a, b) => a + b, 0)).toBe(3);
  });

  it('sets an expiry on every key', async () => {
    const keys = await redis.keys(`${prefix}*`);
    expect(keys.length).toBeGreaterThan(0);
    for (const k of keys) expect(await redis.ttl(k)).toBeGreaterThan(0);
  });
});
