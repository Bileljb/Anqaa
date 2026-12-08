import { V0_PROMPTS, type SeedPrompt } from '@anqa/content';
import { describe, expect, it } from 'vitest';
import { toSeedRows } from './seed-data';

const base: SeedPrompt = {
  slug: 'test',
  validitySource: 'CLOSED_LIST',
  textAr: 'اذكر مدينة عربية',
  category: 'geography',
  difficulty: 1,
  answers: [],
};

describe('toSeedRows', () => {
  it('maps every V0 prompt without key collisions', () => {
    for (const prompt of V0_PROMPTS) {
      const rows = toSeedRows(prompt);
      expect(rows.slug).toBe(prompt.slug);
      expect(rows.answers).toHaveLength(prompt.answers.length);
    }
  });

  it('normalizes keys and drops aliases equal to the answer key', () => {
    const rows = toSeedRows({
      ...base,
      letterRule: 'ج',
      answers: [{ display: 'إل جي', prior: 0.01, aliases: ['ال جي', 'LG', 'lg'] }],
    });
    expect(rows.letterRule).toBe('ج');
    expect(rows.answers[0]).toEqual({
      display: 'إل جي',
      matchKey: 'ال جي',
      priorShare: 0.01,
      aliasKeys: ['lg'],
    });
  });

  it('rejects two answers with the same key', () => {
    const answers = [
      { display: 'القاهرة', prior: 0.1 },
      { display: 'قاهرة', prior: 0.1 },
    ];
    expect(() => toSeedRows({ ...base, answers })).toThrow(/duplicate answer/);
  });

  it('rejects an alias that belongs to another answer', () => {
    const answers = [
      { display: 'دبي', prior: 0.1 },
      { display: 'أبوظبي', prior: 0.1, aliases: ['دبي'] },
    ];
    expect(() => toSeedRows({ ...base, answers })).toThrow(/belongs to both/);
  });

  it('rejects letter-less seed content', () => {
    expect(() => toSeedRows({ ...base, answers: [{ display: '٣٠٠', prior: 0.1 }] })).toThrow(
      /no letters/,
    );
  });
});
