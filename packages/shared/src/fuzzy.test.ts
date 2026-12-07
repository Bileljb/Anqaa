import { describe, expect, it } from 'vitest';
import { findCorrection, levenshtein, maxTypoDistance } from './fuzzy';

describe('levenshtein', () => {
  it('computes edit distance over code points', () => {
    expect(levenshtein('sennheizer', 'sennheiser')).toBe(1);
    expect(levenshtein('kitten', 'sitting')).toBe(3);
    expect(levenshtein('سامسونج', 'سامسونغ')).toBe(1);
    expect(levenshtein('', 'abc')).toBe(3);
  });

  it('bails out early past max', () => {
    expect(levenshtein('aaaaaaaa', 'bbbbbbbb', 2)).toBe(3);
  });
});

describe('maxTypoDistance', () => {
  it('follows §8.2 limits', () => {
    expect(maxTypoDistance('abc')).toBe(0);
    expect(maxTypoDistance('abcd')).toBe(1);
    expect(maxTypoDistance('abcdef')).toBe(1);
    expect(maxTypoDistance('abcdefg')).toBe(2);
  });
});

describe('findCorrection', () => {
  const candidates = [
    { key: 'sennheiser', id: 1 },
    { key: 'sony', id: 2 },
    { key: 'شاورما', id: 3 },
  ];

  it('suggests the closest candidate within the limit', () => {
    expect(findCorrection('sennheizer', candidates)?.id).toBe(1);
    expect(findCorrection('شاورمه', candidates)?.id).toBe(3);
  });

  it('does not correct exact matches, short keys or distant keys', () => {
    expect(findCorrection('sony', candidates)).toBeUndefined();
    expect(findCorrection('son', candidates)).toBeUndefined();
    expect(findCorrection('xxxxheiser', candidates)).toBeUndefined();
  });
});
