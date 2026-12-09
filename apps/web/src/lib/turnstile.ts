/**
 * Cloudflare Turnstile (§8.7, V1.7): one widget per page, invisible unless Cloudflare wants
 * the player to tick a box. Each call returns a fresh single-use token for run/start.
 */

interface TurnstileApi {
  render(el: HTMLElement, opts: Record<string, unknown>): string;
  reset(id: string): void;
  execute(id: string): void;
}

declare global {
  interface Window {
    turnstile?: TurnstileApi;
  }
}

const SCRIPT_SRC = 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit';
const TOKEN_TIMEOUT_MS = 60_000;

let scriptLoad: Promise<TurnstileApi> | undefined;
let widgetId: string | undefined;
let pending: { resolve: (t: string) => void; reject: (e: Error) => void } | undefined;

function loadScript(): Promise<TurnstileApi> {
  scriptLoad ??= new Promise((resolve, reject) => {
    const s = document.createElement('script');
    s.src = SCRIPT_SRC;
    s.async = true;
    s.onload = () =>
      window.turnstile ? resolve(window.turnstile) : reject(new Error('turnstile'));
    s.onerror = () => {
      scriptLoad = undefined;
      reject(new Error('turnstile script failed'));
    };
    document.head.appendChild(s);
  });
  return scriptLoad;
}

function settle(fn: (p: NonNullable<typeof pending>) => void) {
  const p = pending;
  pending = undefined;
  if (p) fn(p);
}

/** Token for run/start, or undefined when no site key is configured (dev). */
export async function turnstileToken(): Promise<string | undefined> {
  const siteKey = process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY;
  if (!siteKey) return undefined;
  const ts = await loadScript();

  if (widgetId === undefined) {
    const host = document.createElement('div');
    host.className = 'fixed inset-x-0 bottom-4 z-50 flex justify-center';
    document.body.appendChild(host);
    widgetId = ts.render(host, {
      sitekey: siteKey,
      appearance: 'interaction-only',
      execution: 'execute',
      language: 'ar',
      callback: (token: string) => settle((p) => p.resolve(token)),
      'error-callback': () => settle((p) => p.reject(new Error('turnstile error'))),
      'expired-callback': () => settle((p) => p.reject(new Error('turnstile expired'))),
    });
  } else {
    ts.reset(widgetId);
  }

  const token = new Promise<string>((resolve, reject) => {
    settle((p) => p.reject(new Error('superseded')));
    pending = { resolve, reject };
    setTimeout(() => settle((p) => p.reject(new Error('turnstile timeout'))), TOKEN_TIMEOUT_MS);
  });
  ts.execute(widgetId);
  return token;
}
