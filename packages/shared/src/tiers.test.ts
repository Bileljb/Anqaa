import { describe, expect, it } from 'vitest';
import { bandForScore, blendedShare, resolveTier, tierForShare } from './tiers';
import { MAX_SCORE, TIER_POINTS } from './tiers.config';

describe('tier table (§3.2)', () => {
  it('has the specified points', () => {
    expect(TIER_POINTS).toEqual({
      common: 10,
      familiar: 30,
      rare: 60,
      gem: 85,
      legend: 100,
      odd: 15,
    });
    expect(MAX_SCORE).toBe(700);
  });
});

describe('blendedShare', () => {
  it('uses the prior when there is no data', () => {
    expect(blendedShare({ count: 0, total: 0, priorShare: 0.2, priorWeight: 200 })).toBeCloseTo(
      0.2,
    );
  });

  it('converges to the observed share with lots of data', () => {
    const s = blendedShare({ count: 10_000, total: 100_000, priorShare: 0.5, priorWeight: 200 });
    expect(s).toBeCloseTo(0.1, 2);
  });

  it('uses a tiny epsilon for unseen answers', () => {
    expect(blendedShare({ count: 1, total: 1, priorWeight: 200 })).toBeLessThan(0.01);
  });
});

describe('tierForShare (§8.5 thresholds)', () => {
  it.each([
    [0.5, 'common'],
    [0.04, 'common'],
    [0.0399, 'familiar'],
    [0.01, 'familiar'],
    [0.0099, 'rare'],
    [0.0025, 'rare'],
    [0.0024, 'gem'],
    [0.0003, 'gem'],
    [0.00029, 'legend'],
  ] as const)('share %f → %s', (share, tier) => {
    expect(tierForShare(share)).toBe(tier);
  });
});

describe('resolveTier', () => {
  const base = { total: 100_000, priorWeight: 200 };

  it.each([1, 2, 3, 100, 20_000, 100_000])(
    'gives odd to an UNCERTAIN answer seen %i times, whatever its share',
    (count) => {
      expect(resolveTier({ ...base, count, validity: 'UNCERTAIN' })).toBe('odd');
      expect(resolveTier({ ...base, count, priorShare: 0.5, validity: 'UNCERTAIN' })).toBe('odd');
    },
  );

  it('lets VALID rare answers reach legend', () => {
    expect(resolveTier({ ...base, count: 1, validity: 'VALID' })).toBe('legend');
  });

  it('scores VALID answers by share', () => {
    expect(resolveTier({ ...base, count: 20_000, validity: 'VALID' })).toBe('common');
    expect(resolveTier({ ...base, count: 2_000, validity: 'VALID' })).toBe('familiar');
  });
});

describe('bandForScore (§3.2 bands)', () => {
  it.each([
    [0, 'common'],
    [150, 'common'],
    [151, 'familiar'],
    [250, 'familiar'],
    [251, 'rare'],
    [350, 'rare'],
    [351, 'gem'],
    [449, 'gem'],
    [450, 'legend'],
    [700, 'legend'],
  ] as const)('%i → %s', (score, band) => {
    expect(bandForScore(score)).toBe(band);
  });
});
