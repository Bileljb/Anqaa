export interface Config {
  port: number;
  dayTz: string;
  promptSeconds: number;
  /** Extra seconds after the deadline during which answers still count (network latency). */
  graceSeconds: number;
  priorWeight: number;
  /**
   * Local playtesting only: treat never-seen answers as VALID so share tiers can be exercised.
   * Off by default; with it on, gibberish scores like a rare answer. Refused in production.
   */
  trustUnseenAnswers: boolean;
  /** Day key that counts as day #1. */
  epochDay: string;
}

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
    priorWeight: num(env.PRIOR_WEIGHT, 200),
    trustUnseenAnswers: env.TRUST_UNSEEN_ANSWERS === 'true',
    epochDay: env.EPOCH_DAY || '2026-12-07',
  };
}

/** Throws for settings that must never run in production; returns warnings to log at startup. */
export function checkConfig(config: Config, env: NodeJS.ProcessEnv = process.env): string[] {
  if (!config.trustUnseenAnswers) return [];
  if (env.NODE_ENV === 'production')
    throw new Error('TRUST_UNSEEN_ANSWERS=true is not allowed with NODE_ENV=production');
  return [
    'TRUST_UNSEEN_ANSWERS=true: never-seen answers (including gibberish) score as VALID. Local playtesting only.',
  ];
}
