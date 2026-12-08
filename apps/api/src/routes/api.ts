import { PLAYER_ID_HEADER, type AnswerRequest } from '@anqa/shared';
import { Router, type Request } from 'express';
import { GameError, type GameService } from '../services/game';

const PLAYER_ID_RE = /^[A-Za-z0-9-]{8,64}$/;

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

export function apiRouter(game: GameService): Router {
  const r = Router();

  r.get('/health', (_req, res) => {
    res.json({ ok: true });
  });

  r.get('/today', async (_req, res) => {
    const today = await game.today();
    res.set('Cache-Control', 'public, max-age=30');
    res.json(today);
  });

  r.post('/run/start', async (req, res) => {
    res.json(await game.startRun(playerId(req)));
  });

  r.post('/run/:id/prompt/:n/show', async (req, res) => {
    res.json(await game.showPrompt(req.params.id, playerId(req), Number(req.params.n)));
  });

  r.post('/run/:id/answer', async (req, res) => {
    res.json(await game.answer(req.params.id, playerId(req), parseAnswer(req.body)));
  });

  r.post('/run/:id/finish', async (req, res) => {
    res.json(await game.finish(req.params.id, playerId(req)));
  });

  return r;
}
