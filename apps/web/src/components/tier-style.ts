import type { Outcome } from '@anqa/shared';

/** Text color class per outcome (literal strings so Tailwind can see them). */
export const OUTCOME_TEXT: Record<Outcome, string> = {
  common: 'text-tier-common',
  familiar: 'text-tier-familiar',
  rare: 'text-tier-rare',
  gem: 'text-tier-gem',
  legend: 'text-tier-legend',
  odd: 'text-tier-odd',
  timeout: 'text-ink-soft',
};
