import { randomBytes } from 'node:crypto';

export interface Config {
  port: number;
  dayTz: string;
  promptSeconds: number;
  /** Extra seconds after the deadline during which answers still count (network latency). */
  graceSeconds: number;
  /** Answers sooner than this after the prompt is shown are refused as non-human (§8.7). */
  minAnswerMs: number;
  priorWeight: number;
  /** Day key that counts as day #1. */
  epochDay: string;
  /** HMAC key for receipts (§7). Empty means unset; see checkConfig. */
  receiptSecret: string;
  /** Redis for live counters (§8.6). Empty: in-memory counters (dev only; see checkConfig). */
  redisUrl: string;
  /** Cloudflare Turnstile secret for run/start (§8.7). Empty: no human check (dev only). */
  turnstileSecret: string;
  /** Express `trust proxy` setting, so rate limits see the player's IP behind proxies. */
  trustProxy: string;
  /** Client IPs exempt from rate limits (load testing). Comma-separated in the env. */
  rateLimitExemptIps: string[];
  /** Sentry DSN for error reports (V1.8). Empty: off. */
  sentryDsn: string;
}

/** Minimum RECEIPT_SECRET length accepted in production. */
const MIN_SECRET_LENGTH = 32;

function num(value: string | undefined, fallback: number): number {
  const n = Number(value);
  return value !== undefined && value !== '' && Number.isFinite(n) ? n : fallback;
}

export function loadConfig(env: NodeJS.ProcessEnv = process.env): Config {
  return {
    port: num(env.API_PORT ?? env.PORT, 4000),
    dayTz: env.DAY_TZ || 'Asia/Riyadh',
    promptSeconds: num(env.PROMPT_SECONDS, 30),
    graceSeconds: 3,
    minAnswerMs: 400,
    priorWeight: num(env.PRIOR_WEIGHT, 200),
    epochDay: env.EPOCH_DAY || '2026-12-07',
    receiptSecret: env.RECEIPT_SECRET ?? '',
    redisUrl: env.REDIS_URL ?? '',
    turnstileSecret: env.TURNSTILE_SECRET ?? '',
    // Dev: the Next.js proxy on localhost forwards X-Forwarded-For. Set per host in production.
    trustProxy: env.TRUST_PROXY || 'loopback',
    rateLimitExemptIps: (env.RATE_LIMIT_EXEMPT_IPS ?? '')
      .split(',')
      .map((ip) => ip.trim())
      .filter(Boolean),
    sentryDsn: env.SENTRY_DSN ?? '',
  };
}

/**
 * Throws for settings that must never run in production. Outside production, fills in what is
 * missing (a random receipt secret) and returns warnings to log at startup.
 */
export function checkConfig(config: Config, env: NodeJS.ProcessEnv = process.env): string[] {
  const production = env.NODE_ENV === 'production';
  const warnings: string[] = [];
  if (config.receiptSecret.length < MIN_SECRET_LENGTH) {
    if (production)
      throw new Error(
        `RECEIPT_SECRET must be set (at least ${MIN_SECRET_LENGTH} characters) in production`,
      );
    config.receiptSecret = randomBytes(32).toString('base64url');
    warnings.push(
      'RECEIPT_SECRET is unset or short: using a random one; receipts break on restart.',
    );
  }
  if (config.redisUrl === '') {
    if (production) throw new Error('REDIS_URL must be set in production');
    warnings.push('REDIS_URL is unset: counts are kept in memory and lost on restart.');
  }
  if (config.turnstileSecret === '') {
    if (production) throw new Error('TURNSTILE_SECRET must be set in production');
    warnings.push('TURNSTILE_SECRET is unset: run/start has no human check.');
  }
  return warnings;
}
