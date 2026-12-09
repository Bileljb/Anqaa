/** Cloudflare Turnstile check on `run/start` (§8.7, V1.7). */

const SITEVERIFY = 'https://challenges.cloudflare.com/turnstile/v0/siteverify';
const TIMEOUT_MS = 5000;

/** True when the token proves a human (or when the check is off); false when Cloudflare says no. */
export type HumanCheck = (token: string | undefined, ip: string | undefined) => Promise<boolean>;

export const noHumanCheck: HumanCheck = async () => true;

/**
 * Verifies tokens with Cloudflare. A missing or rejected token fails. If Cloudflare itself
 * cannot be reached, the start goes through (logged): an outage there must not stop the game,
 * and the rate limits still apply.
 */
export function turnstileCheck(secret: string, fetchImpl: typeof fetch = fetch): HumanCheck {
  return async (token, ip) => {
    if (!token || token.length > 2048) return false;
    const body = new URLSearchParams({ secret, response: token });
    if (ip) body.set('remoteip', ip);
    let res: Response;
    try {
      res = await fetchImpl(SITEVERIFY, {
        method: 'POST',
        body,
        signal: AbortSignal.timeout(TIMEOUT_MS),
      });
    } catch (err) {
      console.warn('turnstile unreachable, allowing start:', (err as Error).name);
      return true;
    }
    if (!res.ok) {
      console.warn(`turnstile answered ${res.status}, allowing start`);
      return true;
    }
    const data = (await res.json().catch(() => ({}))) as { success?: unknown };
    return data.success === true;
  };
}
