import { matchesLetterRule, normalizeAnswer } from '@anqa/shared';
import { describe, expect, it } from 'vitest';
import { V0_PROMPTS } from './v0-prompts';

function key(raw: string): string {
  const r = normalizeAnswer(raw);
  if (!r.ok) throw new Error(`seed does not normalize: ${raw}`);
  return r.key;
}

describe.each(V0_PROMPTS)('seed prompt $slug', (prompt) => {
  it('has no key collisions between answers and aliases', () => {
    const owner = new Map<string, string>();
    for (const a of prompt.answers) {
      for (const raw of [a.display, ...(a.aliases ?? [])]) {
        const k = key(raw);
        const prev = owner.get(k);
        expect(prev === undefined || prev === a.display, `${raw} → ${prev} and ${a.display}`).toBe(
          true,
        );
        owner.set(k, a.display);
      }
    }
  });

  it('has priors summing to at most 1', () => {
    const sum = prompt.answers.reduce((s, a) => s + a.prior, 0);
    expect(sum).toBeLessThanOrEqual(1);
  });

  it('respects its letter rule', () => {
    if (!prompt.letterRule) return;
    for (const a of prompt.answers) {
      expect(matchesLetterRule(key(a.display), prompt.letterRule), a.display).toBe(true);
    }
  });
});

it('has 7 prompts with distinct categories', () => {
  expect(V0_PROMPTS).toHaveLength(7);
  expect(new Set(V0_PROMPTS.map((p) => p.category)).size).toBe(7);
});
