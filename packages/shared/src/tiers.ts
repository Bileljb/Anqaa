import {
  ODD_MAX_COUNT,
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

export function tierForShare(share: number): Exclude<TierId, 'odd'> {
  if (share >= SHARE_THRESHOLDS.common) return 'common';
  if (share >= SHARE_THRESHOLDS.familiar) return 'familiar';
  if (share >= SHARE_THRESHOLDS.rare) return 'rare';
  if (share >= SHARE_THRESHOLDS.gem) return 'gem';
  return 'legend';
}

/**
 * Tier for an accepted (non-INVALID) answer.
 * - UNCERTAIN and seen ≤ ODD_MAX_COUNT times → `odd`.
 * - `gem`/`legend` require VALID; an UNCERTAIN answer that would reach them is capped at `rare`.
 *   (The spec leaves this case open; capping keeps unverified answers from out-scoring verified ones.)
 */
export function resolveTier(
  input: ShareInput & { validity: Exclude<Validity, 'INVALID'> },
): TierId {
  if (input.validity === 'UNCERTAIN' && input.count <= ODD_MAX_COUNT) return 'odd';
  const tier = tierForShare(blendedShare(input));
  if (input.validity !== 'VALID' && (tier === 'gem' || tier === 'legend')) return 'rare';
  return tier;
}

export function bandForScore(score: number): BandId {
  let band: BandId = 'common';
  for (const b of SCORE_BANDS) if (score >= b.min) band = b.id;
  return band;
}
