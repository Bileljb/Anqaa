import * as Sentry from '@sentry/node';

/**
 * Error reporting (V1.8): Sentry when SENTRY_DSN is set, otherwise nothing. Events never carry
 * request bodies (raw player answers, §0 rule 6), cookies, query strings or the player id.
 */

interface RequestLike {
  [key: string]: unknown;
  data?: unknown;
  cookies?: unknown;
  query_string?: unknown;
  headers?: Record<string, string>;
}

const DROPPED_HEADERS = new Set(['x-player-id', 'cookie', 'x-forwarded-for', 'x-real-ip']);

export function scrubEvent<E extends { request?: object; user?: unknown }>(event: E): E {
  // Sentry's request type is wider than what we touch; the fields below are all optional.
  const req = event.request as RequestLike | undefined;
  if (req) {
    delete req.data;
    delete req.cookies;
    delete req.query_string;
    if (req.headers)
      req.headers = Object.fromEntries(
        Object.entries(req.headers).filter(([k]) => !DROPPED_HEADERS.has(k.toLowerCase())),
      );
  }
  delete event.user;
  return event;
}

let enabled = false;

export function initMonitoring(dsn: string, environment: string): boolean {
  if (!dsn) return false;
  Sentry.init({
    dsn,
    environment,
    // v11 collects most of this by default; frame variables and DB query data could hold raw
    // answers, so everything request- or player-shaped is off. scrubEvent is the second guard.
    dataCollection: {
      userInfo: false,
      cookies: false,
      httpHeaders: false,
      httpBodies: [],
      urlQueryParams: false,
      databaseQueryData: false,
      stackFrameVariables: false,
    },
    tracesSampleRate: 0,
    beforeSend: (event) => scrubEvent(event),
  });
  enabled = true;
  return true;
}

/** Unexpected (500) errors only; game errors such as 404/409 are normal play. */
export function reportError(err: unknown): void {
  if (enabled) Sentry.captureException(err);
}

/** Sends queued events before the process exits. */
export async function flushMonitoring(): Promise<void> {
  if (enabled) await Sentry.flush(2000);
}
