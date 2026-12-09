import type { Request, RequestHandler } from 'express';

/**
 * Fixed-window counters kept in the API process (§8.7, V1.7). One instance serves the game
 * in V1, and Upstash's free tier counts every command, so limits stay out of Redis. Running
 * several API instances would need a shared (Redis) limiter instead.
 */
export class MemoryRateLimiter {
  private readonly windows = new Map<string, { count: number; resetAt: number }>();
  private readonly exempt: ReadonlySet<string>;

  constructor(
    private readonly now: () => number = Date.now,
    private readonly maxKeys = 100_000,
    /** Client IPs never limited, e.g. the load-test machine (RATE_LIMIT_EXEMPT_IPS). */
    exemptIps: readonly string[] = [],
  ) {
    this.exempt = new Set(exemptIps);
  }

  isExempt(ip: string | undefined): boolean {
    return ip !== undefined && this.exempt.has(ip);
  }

  /** Counts one hit; returns the seconds to wait when over `limit`, else 0. */
  hit(key: string, limit: number, windowMs: number): number {
    const now = this.now();
    let w = this.windows.get(key);
    if (!w || w.resetAt <= now) {
      if (!w && this.windows.size >= this.maxKeys) this.sweep(now);
      w = { count: 0, resetAt: now + windowMs };
      this.windows.set(key, w);
    }
    w.count += 1;
    return w.count > limit ? Math.ceil((w.resetAt - now) / 1000) : 0;
  }

  get size(): number {
    return this.windows.size;
  }

  private sweep(now: number): void {
    for (const [k, w] of this.windows) if (w.resetAt <= now) this.windows.delete(k);
    // Still full (a flood of distinct keys): start over rather than grow without bound.
    if (this.windows.size >= this.maxKeys) this.windows.clear();
  }
}

export interface LimitRule {
  /** Namespaces the counters, e.g. "start:ip". */
  name: string;
  limit: number;
  windowMs: number;
  /** Who is counted; undefined skips the rule (e.g. no player id yet: the route answers 400). */
  key: (req: Request) => string | undefined;
}

export function rateLimit(limiter: MemoryRateLimiter, ...rules: LimitRule[]): RequestHandler {
  return (req, res, next) => {
    if (limiter.isExempt(req.ip)) {
      next();
      return;
    }
    for (const rule of rules) {
      const who = rule.key(req);
      if (who === undefined) continue;
      const wait = limiter.hit(`${rule.name}:${who}`, rule.limit, rule.windowMs);
      if (wait > 0) {
        res.set('Retry-After', String(wait));
        res.status(429).json({ error: 'too many requests' });
        return;
      }
    }
    next();
  };
}
