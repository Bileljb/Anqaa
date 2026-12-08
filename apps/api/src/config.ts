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
  };
}

/**
 * Throws for settings that must never run in production. Outside production, fills in what is
 * missing (a random receipt secret) and returns warnings to log at startup.
 */
export function checkConfig(config: Config, env: NodeJS.ProcessEnv = process.env): string[] {
  if (config.receiptSecret.length >= MIN_SECRET_LENGTH) return [];
  if (env.NODE_ENV === 'production')
    throw new Error(
      `RECEIPT_SECRET must be set (at least ${MIN_SECRET_LENGTH} characters) in production`,
    );
  config.receiptSecret = randomBytes(32).toString('base64url');
  return ['RECEIPT_SECRET is unset or short: using a random one; receipts break on restart.'];
}
