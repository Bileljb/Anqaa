import express, { type ErrorRequestHandler } from 'express';
import { MemoryRateLimiter } from './lib/rate-limit';
import { noHumanCheck, type HumanCheck } from './lib/turnstile';
import { apiRouter } from './routes/api';
import { GameError, type GameService } from './services/game';

export interface AppOptions {
  /** Turnstile check on run/start; off by default (tests, dev without TURNSTILE_SECRET). */
  humanCheck?: HumanCheck;
  limiter?: MemoryRateLimiter;
  /** Express `trust proxy` value (see Config.trustProxy). */
  trustProxy?: string;
  /** Called with errors that become a 500 (error reporting). */
  onUnexpectedError?: (err: unknown) => void;
}

export function createApp(game: GameService, options: AppOptions = {}): express.Express {
  const app = express();
  app.disable('x-powered-by');
  app.set('trust proxy', trustProxyValue(options.trustProxy ?? 'loopback'));
  app.use(express.json({ limit: '2kb' }));
  app.use((_req, res, next) => {
    res.set('Cache-Control', 'no-store');
    next();
  });
  app.use(
    '/api',
    apiRouter(game, {
      humanCheck: options.humanCheck ?? noHumanCheck,
      limiter: options.limiter ?? new MemoryRateLimiter(),
    }),
  );
  app.use('/api', (_req, res) => {
    res.status(404).json({ error: 'not found' });
  });

  const onError: ErrorRequestHandler = (err: unknown, _req, res, _next) => {
    if (err instanceof GameError) {
      res.status(err.status).json({ error: err.message });
      return;
    }
    const status = (err as { status?: number }).status;
    if (status && status >= 400 && status < 500) {
      res.status(status).json({ error: 'bad request' });
      return;
    }
    // Log the error only: request bodies hold raw player input (§0 rule 6).
    console.error(err);
    options.onUnexpectedError?.(err);
    res.status(500).json({ error: 'internal error' });
  };
  app.use(onError);
  return app;
}

/** "2" → 2 hops, "true"/"false" → booleans, anything else (e.g. "loopback, 10.0.0.0/8") as is. */
function trustProxyValue(value: string): string | number | boolean {
  if (/^\d+$/.test(value)) return Number(value);
  if (value === 'true' || value === 'false') return value === 'true';
  return value;
}
