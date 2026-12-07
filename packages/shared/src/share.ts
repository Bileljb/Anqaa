import type { Outcome } from './scoring';
import { TIER_EMOJI, TIMEOUT_EMOJI } from './tiers.config';

const RLM = '\u200F';

export interface ShareTextInput {
  /** Brand name from i18n, e.g. "عنقاء". */
  title: string;
  dayNumber: number;
  score: number;
  outcomes: readonly Outcome[];
}

/**
 * Spoiler-free share string (§3.4). Each line starts with RLM so WhatsApp/Telegram
 * lay it out right-to-left even when a line begins with digits or emoji.
 */
export function buildShareText({ title, dayNumber, score, outcomes }: ShareTextInput): string {
  const emojis = outcomes.map((o) => (o === 'timeout' ? TIMEOUT_EMOJI : TIER_EMOJI[o])).join('');
  return [`${RLM}${title} #${dayNumber} 🪶`, `${RLM}${score}`, '', `${RLM}${emojis}`].join('\n');
}
