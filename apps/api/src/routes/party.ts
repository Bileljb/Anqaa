import { cleanRoomCode, isRoomCode, PLAYER_ID_HEADER, type PartyAnswerRequest } from '@anqa/shared';
import { Router, type Request } from 'express';
import { rateLimit, type LimitRule, type MemoryRateLimiter } from '../lib/rate-limit';
import type { HumanCheck } from '../lib/turnstile';
import { PartyError, type PartyService } from '../services/party';

const PLAYER_ID_RE = /^[A-Za-z0-9-]{8,64}$/;
const MINUTE = 60_000;

function playerId(req: Request): string {
  const id = req.header(PLAYER_ID_HEADER);
  if (!id || !PLAYER_ID_RE.test(id)) throw new PartyError(400, 'not_member');
  return id;
}

function roomCode(req: Request): string {
  const code = cleanRoomCode(String(req.params.code ?? ''));
  if (!isRoomCode(code)) throw new PartyError(404, 'not_found');
  return code;
}

function body(req: Request): Record<string, unknown> {
  return (req.body ?? {}) as Record<string, unknown>;
}

const byIp = (req: Request) => req.ip ?? 'unknown';
const byPlayer = (req: Request) => {
  const id = req.header(PLAYER_ID_HEADER);
  return id && PLAYER_ID_RE.test(id) ? id : undefined;
};

/** Polling once a second is 60 a minute per player; actions are a few per round. */
const LIMITS = {
  createIp: { name: 'party-create:ip', limit: 10, windowMs: 10 * MINUTE, key: byIp },
  joinIp: { name: 'party-join:ip', limit: 40, windowMs: 10 * MINUTE, key: byIp },
  poll: { name: 'party-poll:player', limit: 150, windowMs: MINUTE, key: byPlayer },
  act: { name: 'party-act:player', limit: 60, windowMs: MINUTE, key: byPlayer },
} satisfies Record<string, LimitRule>;

export interface PartyRouterDeps {
  humanCheck: HumanCheck;
  limiter: MemoryRateLimiter;
}

/** Party rooms (§9.2), mounted at /api/party. Errors are `{ error: PartyErrorCode }`. */
export function partyRouter(party: PartyService, { humanCheck, limiter }: PartyRouterDeps): Router {
  const r = Router();
  const limit = (...rules: LimitRule[]) => rateLimit(limiter, ...rules);

  r.post('/', limit(LIMITS.createIp, LIMITS.act), async (req, res) => {
    const player = playerId(req);
    const b = body(req);
    const token = typeof b.turnstileToken === 'string' ? b.turnstileToken : undefined;
    if (!(await humanCheck(token, req.ip))) {
      res.status(403).json({ error: 'human check failed' });
      return;
    }
    const view = await party.create(
      player,
      req.ip ?? 'unknown',
      Number(b.maxPlayers),
      typeof b.nickname === 'string' ? b.nickname : '',
    );
    res.json(view);
  });

  r.post('/:code/join', limit(LIMITS.joinIp, LIMITS.act), (req, res) => {
    const b = body(req);
    res.json(
      party.join(roomCode(req), playerId(req), typeof b.nickname === 'string' ? b.nickname : ''),
    );
  });

  r.get('/:code', limit(LIMITS.poll), (req, res) => {
    res.json(party.state(roomCode(req), playerId(req)));
  });

  r.post('/:code/start', limit(LIMITS.act), async (req, res) => {
    res.json(await party.start(roomCode(req), playerId(req)));
  });

  r.post('/:code/answer', limit(LIMITS.act), async (req, res) => {
    const b = body(req);
    if (typeof b.input !== 'string' || b.input.length > 256) {
      res.status(400).json({ error: 'invalid answer body' });
      return;
    }
    const answer: PartyAnswerRequest = {
      input: b.input,
      confirmCorrection: b.confirmCorrection === true,
    };
    res.json(await party.answer(roomCode(req), playerId(req), answer));
  });

  r.post('/:code/rematch', limit(LIMITS.act), (req, res) => {
    res.json(party.rematch(roomCode(req), playerId(req)));
  });

  r.post('/:code/leave', limit(LIMITS.act), (req, res) => {
    party.leave(roomCode(req), playerId(req));
    res.status(204).end();
  });

  return r;
}
