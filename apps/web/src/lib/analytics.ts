/**
 * Product analytics (§11, V1.8) through Umami: cookieless, no personal data. A no-op until
 * NEXT_PUBLIC_UMAMI_WEBSITE_ID is set, and for players who opted out on the privacy page.
 * Never send answers or other free text.
 */

type EventData = Record<string, string | number>;

declare global {
  interface Window {
    umami?: { track(event: string, data?: EventData): void };
  }
}

export type AnalyticsEvent =
  | { name: 'run_start' }
  | { name: 'prompt_answered'; data: { tier: string } }
  | { name: 'run_finish'; data: { score: number } }
  | { name: 'share_click'; data: { channel: string } };

export function track(event: AnalyticsEvent): void {
  try {
    window.umami?.track(event.name, 'data' in event ? event.data : undefined);
  } catch {
    // Analytics must never break the game.
  }
}

/** Umami's own opt-out switch (read by its script). */
const OPT_OUT_KEY = 'umami.disabled';

export function analyticsOptedOut(): boolean {
  try {
    return localStorage.getItem(OPT_OUT_KEY) === '1';
  } catch {
    return false;
  }
}

export function setAnalyticsOptOut(optOut: boolean): void {
  try {
    if (optOut) localStorage.setItem(OPT_OUT_KEY, '1');
    else localStorage.removeItem(OPT_OUT_KEY);
  } catch {
    // Storage blocked: nothing is remembered, and nothing to do.
  }
}
