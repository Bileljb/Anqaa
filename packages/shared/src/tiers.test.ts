import { describe, expect, it } from 'vitest';
import { bandForScore, blendedShare, priorFromSitelinks, tierForShare } from './tiers';
import { MAX_SCORE, TIER_POINTS } from './tiers.config';

describe('tier table (§3.2)', () => {
  it('has the specified points', () => {
    expect(TIER_POINTS).toEqual({
      common: 10,
      familiar: 30,
      rare: 60,
      gem: 85,
      legend: 100,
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

describe('tierForShare(blendedShare(...))', () => {
  const base = { total: 100_000, priorWeight: 200 };

  it('gives a first answer on an empty prompt exactly its prior', () => {
    const first = { count: 0, total: 0, priorWeight: 200 };
    expect(blendedShare({ ...first, priorShare: 0.0002 })).toBeCloseTo(0.0002, 10);
    expect(tierForShare(blendedShare({ ...first, priorShare: 0.0002 }))).toBe('legend');
  });

  it('lets a rare answer reach legend', () => {
    expect(tierForShare(blendedShare({ ...base, count: 1 }))).toBe('legend');
  });

  it('scores by share', () => {
    expect(tierForShare(blendedShare({ ...base, count: 20_000 }))).toBe('common');
    expect(tierForShare(blendedShare({ ...base, count: 2_000 }))).toBe('familiar');
  });
});

describe('priorFromSitelinks (§8.4)', () => {
  it.each([
    [250, 0.01],
    [60, 0.01],
    [59, 0.008],
    [30, 0.008],
    [29, 0.003],
    [15, 0.003],
    [14, 0.001],
    [5, 0.001],
    [4, 0.0002],
    [0, 0.0002],
  ] as const)('%i sitelinks → %f', (links, prior) => {
    expect(priorFromSitelinks(links)).toBe(prior);
  });

  it('does not score a famous city like a village', () => {
    const first = { count: 0, total: 0, priorWeight: 200 };
    const cairo = tierForShare(blendedShare({ ...first, priorShare: priorFromSitelinks(240) }));
    const village = tierForShare(blendedShare({ ...first, priorShare: priorFromSitelinks(3) }));
    expect(cairo).toBe('familiar');
    expect(village).toBe('legend');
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
