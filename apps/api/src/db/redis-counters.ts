/**
 * Redis counters (PROJECT_SPEC §8.6). Keys per daily set (the `{setId}` hash tag keeps a set's
 * keys in one cluster slot):
 *   cnt:{set}:{pos}   HASH canonicalId → count     tot:{set}:{pos}  total accepted answers
 *   scores:{set}      ZSET runId → final score     hist:{set}       HASH bin → runs
 *   ready:{set}       marker: scores were loaded from Postgres
 * Each operation is one Lua call. When the keys are missing (new day, or Redis lost its data),
 * the call reports it and the keys are rebuilt from Postgres before retrying, so a Redis reset
 * loses at most the counts since the last flush. Only prompts that changed are flushed, so an
 * idle server sends Redis nothing (Upstash bills per command).
 */
import { binFor, HISTOGRAM_BINS } from '@anqa/shared';
import { Redis } from 'ioredis';
import type { Counters, DurableCounts, ScoreStats } from '../services/counters';
import type { PromptCounts } from '../services/store';

/** Keys outlive their day so late finishes and the rollover flush still find them. */
const TTL_SECONDS = 3 * 86_400;

const INCREMENT = `
if redis.call('EXISTS', KEYS[2]) == 0 then return false end
local c = redis.call('HINCRBY', KEYS[1], ARGV[1], 1)
if redis.call('TTL', KEYS[1]) < 0 then redis.call('EXPIRE', KEYS[1], ARGV[2]) end
return {c, redis.call('INCR', KEYS[2])}`;

const COUNTS = `
if redis.call('EXISTS', KEYS[2]) == 0 then return false end
return redis.call('HGETALL', KEYS[1])`;

const LOAD_COUNTS = `
if redis.call('EXISTS', KEYS[2]) == 1 then return 0 end
for i = 3, #ARGV, 2 do redis.call('HSET', KEYS[1], ARGV[i], ARGV[i + 1]) end
if #ARGV > 2 then redis.call('EXPIRE', KEYS[1], ARGV[1]) end
redis.call('SET', KEYS[2], ARGV[2], 'EX', ARGV[1])
return 1`;

const ADD_SCORE = `
if redis.call('EXISTS', KEYS[3]) == 0 then return false end
if redis.call('ZADD', KEYS[1], 'NX', ARGV[2], ARGV[1]) == 1 then
  redis.call('HINCRBY', KEYS[2], ARGV[3], 1)
  if redis.call('TTL', KEYS[1]) < 0 then
    redis.call('EXPIRE', KEYS[1], ARGV[4])
    redis.call('EXPIRE', KEYS[2], ARGV[4])
  end
end
return 1`;

const LOAD_SCORES = `
if redis.call('EXISTS', KEYS[3]) == 1 then return 0 end
for i = 2, #ARGV, 3 do
  if redis.call('ZADD', KEYS[1], 'NX', ARGV[i + 1], ARGV[i]) == 1 then
    redis.call('HINCRBY', KEYS[2], ARGV[i + 2], 1)
  end
end
if #ARGV > 1 then
  redis.call('EXPIRE', KEYS[1], ARGV[1])
  redis.call('EXPIRE', KEYS[2], ARGV[1])
end
redis.call('SET', KEYS[3], 1, 'EX', ARGV[1])
return 1`;

const STATS = `
if redis.call('EXISTS', KEYS[3]) == 0 then return false end
return {redis.call('ZCARD', KEYS[1]), redis.call('ZCOUNT', KEYS[1], '-inf', '(' .. ARGV[1]), redis.call('HGETALL', KEYS[2])}`;

type Reply = (string | number)[] | null;

function pairs(flat: (string | number)[]): Map<string, number> {
  const m = new Map<string, number>();
  for (let i = 0; i + 1 < flat.length; i += 2) m.set(String(flat[i]), Number(flat[i + 1]));
  return m;
}

export class RedisCounters implements Counters {
  /** Prompts with increments not yet flushed, as `setId|position`. */
  private readonly dirty = new Set<string>();
  private timer: NodeJS.Timeout | undefined;

  constructor(
    private readonly redis: Redis,
    private readonly durable: DurableCounts,
    /** Key prefix, e.g. `test:abc:` for integration tests. */
    private readonly prefix = '',
  ) {}

  async increment(dailySetId: string, position: number, canonicalId: string) {
    const k = this.promptKeys(dailySetId, position);
    let reply = (await this.redis.eval(INCREMENT, 2, ...k, canonicalId, TTL_SECONDS)) as Reply;
    if (reply === null) {
      await this.loadCounts(dailySetId, position);
      reply = (await this.redis.eval(INCREMENT, 2, ...k, canonicalId, TTL_SECONDS)) as Reply;
    }
    if (reply === null) throw new Error('redis counters vanished during increment');
    this.dirty.add(`${dailySetId}|${position}`);
    return { count: Number(reply[0]), total: Number(reply[1]) };
  }

  async counts(dailySetId: string, position: number): Promise<PromptCounts> {
    const k = this.promptKeys(dailySetId, position);
    let reply = (await this.redis.eval(COUNTS, 2, ...k)) as Reply;
    if (reply === null) {
      await this.loadCounts(dailySetId, position);
      reply = ((await this.redis.eval(COUNTS, 2, ...k)) as Reply) ?? [];
    }
    const byCanonical = pairs(reply);
    let total = 0;
    for (const v of byCanonical.values()) total += v;
    return { byCanonical, total };
  }

  async addScore(dailySetId: string, runId: string, score: number): Promise<void> {
    const k = this.scoreKeys(dailySetId);
    const args = [runId, score, binFor(score), TTL_SECONDS];
    if ((await this.redis.eval(ADD_SCORE, 3, ...k, ...args)) !== null) return;
    // Rebuilding from Postgres includes this run, since it was finished there first.
    await this.loadScores(dailySetId);
    await this.redis.eval(ADD_SCORE, 3, ...k, ...args);
  }

  async scoreStats(dailySetId: string, score: number): Promise<ScoreStats> {
    const k = this.scoreKeys(dailySetId);
    let reply = (await this.redis.eval(STATS, 3, ...k, score)) as [number, number, string[]] | null;
    if (reply === null) {
      await this.loadScores(dailySetId);
      reply = (await this.redis.eval(STATS, 3, ...k, score)) as [number, number, string[]] | null;
    }
    const histogram = new Array<number>(HISTOGRAM_BINS).fill(0);
    if (!reply) return { sample: 0, below: 0, histogram };
    for (const [bin, n] of pairs(reply[2])) histogram[Number(bin)] = n;
    return { sample: Number(reply[0]), below: Number(reply[1]), histogram };
  }

  /** Copies changed prompts' counts to Postgres. Failed prompts stay queued for the next flush. */
  async flush(): Promise<number> {
    const batch = [...this.dirty];
    this.dirty.clear();
    for (const [i, item] of batch.entries()) {
      const [dailySetId, pos] = item.split('|') as [string, string];
      try {
        const k = this.promptKeys(dailySetId, Number(pos));
        const reply = (await this.redis.eval(COUNTS, 2, ...k)) as Reply;
        if (reply !== null) await this.durable.saveCounts(dailySetId, Number(pos), pairs(reply));
      } catch (err) {
        for (const rest of batch.slice(i)) this.dirty.add(rest);
        throw err;
      }
    }
    return batch.length;
  }

  /** Flushes every `intervalMs` (§8.6: 60 s). Errors are logged and retried on the next tick. */
  start(intervalMs = 60_000): void {
    this.timer = setInterval(() => {
      this.flush().catch((err: unknown) => console.error('counter flush failed', err));
    }, intervalMs);
    this.timer.unref();
  }

  /** Stops the timer and flushes what is left (shutdown). */
  async stop(): Promise<void> {
    clearInterval(this.timer);
    await this.flush();
  }

  private async loadCounts(dailySetId: string, position: number): Promise<void> {
    const counts = await this.durable.loadCounts(dailySetId, position);
    let total = 0;
    const flat: (string | number)[] = [];
    for (const [id, n] of counts) {
      flat.push(id, n);
      total += n;
    }
    await this.redis.eval(
      LOAD_COUNTS,
      2,
      ...this.promptKeys(dailySetId, position),
      TTL_SECONDS,
      total,
      ...flat,
    );
  }

  private async loadScores(dailySetId: string): Promise<void> {
    const scores = await this.durable.loadScores(dailySetId);
    const flat: (string | number)[] = [];
    for (const [runId, score] of scores) flat.push(runId, score, binFor(score));
    await this.redis.eval(LOAD_SCORES, 3, ...this.scoreKeys(dailySetId), TTL_SECONDS, ...flat);
  }

  private promptKeys(dailySetId: string, position: number): [string, string] {
    const tag = `{${dailySetId}}`;
    return [`${this.prefix}cnt:${tag}:${position}`, `${this.prefix}tot:${tag}:${position}`];
  }

  private scoreKeys(dailySetId: string): [string, string, string] {
    const tag = `{${dailySetId}}`;
    return [
      `${this.prefix}scores:${tag}`,
      `${this.prefix}hist:${tag}`,
      `${this.prefix}ready:${tag}`,
    ];
  }
}
