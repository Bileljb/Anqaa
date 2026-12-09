import { PLAYER_ID_HEADER, type AnswerRequest } from '@anqa/shared';
import { Router, type Request } from 'express';
import { rateLimit, type LimitRule, type MemoryRateLimiter } from '../lib/rate-limit';
import type { HumanCheck } from '../lib/turnstile';
import { GameError, type GameService } from '../services/game';

const PLAYER_ID_RE = /^[A-Za-z0-9-]{8,64}$/;
const MINUTE = 60_000;

function playerId(req: Request): string {
  const id = req.header(PLAYER_ID_HEADER);
  if (!id || !PLAYER_ID_RE.test(id)) throw new GameError(400, 'missing or invalid player id');
  return id;
}

function parseAnswer(body: unknown): AnswerRequest {
  const b = (body ?? {}) as Partial<Record<keyof AnswerRequest, unknown>>;
  if (typeof b.n !== 'number' || typeof b.input !== 'string' || b.input.length > 256) {
    throw new GameError(400, 'invalid answer body');
  }
  return { n: b.n, input: b.input, confirmCorrection: b.confirmCorrection === true };
}

const byIp = (req: Request) => req.ip ?? 'unknown';
const byPlayer = (req: Request) => {
  const id = req.header(PLAYER_ID_HEADER);
  return id && PLAYER_ID_RE.test(id) ? id : undefined;
};

/**
 * Limits (§8.7): a whole run is about 16 calls, so these only bite on scripts. Per IP stays
 * generous because many players can share one (mobile carrier NAT, campus Wi-Fi).
 */
const LIMITS = {
  all: { name: 'all:ip', limit: 600, windowMs: MINUTE, key: byIp },
  startIp: { name: 'start:ip', limit: 30, windowMs: 10 * MINUTE, key: byIp },
  startPlayer: { name: 'start:player', limit: 10, windowMs: 10 * MINUTE, key: byPlayer },
  play: { name: 'play:player', limit: 120, windowMs: MINUTE, key: byPlayer },
  feedbackPlayer: { name: 'feedback:player', limit: 5, windowMs: 60 * MINUTE, key: byPlayer },
  suggestPlayer: { name: 'suggest:player', limit: 5, windowMs: 60 * MINUTE, key: byPlayer },
  suggestIp: { name: 'suggest:ip', limit: 20, windowMs: 60 * MINUTE, key: byIp },
} satisfies Record<string, LimitRule>;

export interface RouterDeps {
  humanCheck: HumanCheck;
  limiter: MemoryRateLimiter;
}

/** Seconds a `/today` response may be cached: at most `max`, and never past the daily reset. */
export function todayMaxAge(resetsAt: string, now: number, max: number): number {
  return Math.max(0, Math.min(max, Math.floor((Date.parse(resetsAt) - now) / 1000)));
}

export function apiRouter(game: GameService, { humanCheck, limiter }: RouterDeps): Router {
  const r = Router();
  const limit = (...rules: LimitRule[]) => rateLimit(limiter, ...rules);

  r.get('/health', (_req, res) => {
    res.json({ ok: true });
  });

  r.use(limit(LIMITS.all));

  r.get('/today', async (_req, res) => {
    const today = await game.today();
    const now = Date.now();
    // Browsers keep it 30 s, shared caches (CDN) 60 s; both stop at midnight so no stale day.
    res.set(
      'Cache-Control',
      `public, max-age=${todayMaxAge(today.resetsAt, now, 30)}, s-maxage=${todayMaxAge(today.resetsAt, now, 60)}`,
    );
    res.json(today);
  });

  const requireHuman = async (req: Request) => {
    const token = (req.body as { turnstileToken?: unknown } | undefined)?.turnstileToken;
    if (!(await humanCheck(typeof token === 'string' ? token : undefined, req.ip)))
      throw new GameError(403, 'human check failed');
  };

  r.post('/run/start', limit(LIMITS.startIp, LIMITS.startPlayer), async (req, res) => {
    const player = playerId(req);
    await requireHuman(req);
    res.json(await game.startRun(player));
  });

  r.post('/feedback', limit(LIMITS.feedbackPlayer), async (req, res) => {
    playerId(req);
    const { rating } = (req.body ?? {}) as { rating?: unknown };
    await game.feedback(typeof rating === 'number' ? rating : NaN);
    res.status(204).end();
  });

  // Turnstile too: free text is what spam bots go for (§7).
  r.post('/suggest', limit(LIMITS.suggestIp, LIMITS.suggestPlayer), async (req, res) => {
    const player = playerId(req);
    const { text } = (req.body ?? {}) as { text?: unknown };
    if (typeof text !== 'string' || text.length > 1000)
      throw new GameError(400, 'invalid suggestion');
    await requireHuman(req);
    await game.suggest(player, text);
    res.status(204).end();
  });

  r.post('/run/:id/prompt/:n/show', limit(LIMITS.play), async (req, res) => {
    res.json(await game.showPrompt(String(req.params.id), playerId(req), Number(req.params.n)));
  });

  r.post('/run/:id/answer', limit(LIMITS.play), async (req, res) => {
    res.json(await game.answer(String(req.params.id), playerId(req), parseAnswer(req.body)));
  });

  r.post('/run/:id/finish', limit(LIMITS.play), async (req, res) => {
    res.json(await game.finish(String(req.params.id), playerId(req)));
  });

  return r;
}
