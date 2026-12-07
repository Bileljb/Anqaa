export interface Config {
  port: number;
  dayTz: string;
  promptSeconds: number;
  /** Extra seconds after the deadline during which answers still count (network latency). */
  graceSeconds: number;
  priorWeight: number;
  /** V0 only: no validity check exists yet, so never-seen answers can be trusted as VALID. */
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
    trustUnseenAnswers: (env.TRUST_UNSEEN_ANSWERS ?? 'true') === 'true',
    epochDay: env.EPOCH_DAY || '2026-12-07',
  };
}
