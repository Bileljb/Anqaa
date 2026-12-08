import {
  SCORE_BANDS,
  SHARE_THRESHOLDS,
  UNSEEN_PRIOR_SHARE,
  type BandId,
  type TierId,
} from './tiers.config';

export type Validity = 'VALID' | 'INVALID' | 'UNCERTAIN';

export interface ShareInput {
  /** Times this canonical answer was given, including the current answer (increment first, §8.5). */
  count: number;
  /** Valid answers to this prompt, including the current answer. */
  total: number;
  /** Cold-start estimate in [0, 1]; undefined for answers the prior did not predict. */
  priorShare?: number | undefined;
  priorWeight: number;
}

/** share = (count + W·prior) / (total + W)  (§8.5) */
export function blendedShare({ count, total, priorShare, priorWeight }: ShareInput): number {
  const prior = priorShare ?? UNSEEN_PRIOR_SHARE;
  const denominator = total + priorWeight;
  if (denominator <= 0) return 0;
  return (count + priorWeight * prior) / denominator;
}

/** Tier for a share. Only VALID answers are scored; everything else is rejected (§8.5). */
export function tierForShare(share: number): TierId {
  if (share >= SHARE_THRESHOLDS.common) return 'common';
  if (share >= SHARE_THRESHOLDS.familiar) return 'familiar';
  if (share >= SHARE_THRESHOLDS.rare) return 'rare';
  if (share >= SHARE_THRESHOLDS.gem) return 'gem';
  return 'legend';
}

export function bandForScore(score: number): BandId {
  let band: BandId = 'common';
  for (const b of SCORE_BANDS) if (score >= b.min) band = b.id;
  return band;
}
