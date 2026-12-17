import type { Outcome } from './scoring';
import { TIER_EMOJI, TIMEOUT_EMOJI } from './tiers.config';

const RLM = '\u200F';

export interface ShareTextInput {
  /** Brand name from i18n, e.g. "عنقاء". */
  title: string;
  dayNumber: number;
  score: number;
  outcomes: readonly Outcome[];
  /** Highest sky zone and altitude, already worded (e.g. «النجوم · 4500م»), on its own line. */
  zoneLine?: string;
}

/**
 * Spoiler-free share string (§3.4). Each line starts with RLM so WhatsApp/Telegram
 * lay it out right-to-left even when a line begins with digits or emoji.
 */
export function buildShareText({
  title,
  dayNumber,
  score,
  outcomes,
  zoneLine,
}: ShareTextInput): string {
  const emojis = outcomes.map((o) => (o === 'timeout' ? TIMEOUT_EMOJI : TIER_EMOJI[o])).join('');
  return [
    `${RLM}${title} #${dayNumber} 🪶`,
    `${RLM}${score}`,
    ...(zoneLine ? [`${RLM}${zoneLine}`] : []),
    '',
    `${RLM}${emojis}`,
  ].join('\n');
}

export type ShareTarget = 'whatsapp' | 'telegram' | 'x';

/** Share text with the game link on its own line, as pasted into chats. */
export function withShareLink(text: string, url: string): string {
  return `${text}\n\n${url}`;
}

/** Intent URLs for the share buttons, WhatsApp first (§3.4). */
export function shareIntentUrls(text: string, url: string): Record<ShareTarget, string> {
  const full = encodeURIComponent(withShareLink(text, url));
  return {
    whatsapp: `https://wa.me/?text=${full}`,
    telegram: `https://t.me/share/url?url=${encodeURIComponent(url)}&text=${encodeURIComponent(text)}`,
    x: `https://x.com/intent/post?text=${full}`,
  };
}
