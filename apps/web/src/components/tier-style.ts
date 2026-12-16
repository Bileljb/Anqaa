import { OUTCOME_COLOR } from '@anqa/content/theme';
import type { Outcome } from '@anqa/shared';
import type { CSSProperties } from 'react';

/** Inline text color for an outcome, from the shared sky palette (AA on every sky color). */
export const outcomeText = (o: Outcome): CSSProperties => ({ color: OUTCOME_COLOR[o] });
