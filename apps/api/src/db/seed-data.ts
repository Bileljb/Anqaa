import type { SeedPrompt } from '@anqa/content';
import { hasLetters, normalizeAnswer } from '@anqa/shared';

export interface SeedAnswerRow {
  display: string;
  matchKey: string;
  priorShare: number;
  /** Normalized alias keys, excluding the answer's own key. */
  aliasKeys: string[];
}

export interface SeedPromptRow {
  slug: string;
  textAr: string;
  category: string;
  difficulty: number;
  letterRule: string | null;
  validitySource: SeedPrompt['validitySource'];
  answers: SeedAnswerRow[];
}

/** Normalized key for seed content. Throws on content that players could never match. */
export function seedKey(raw: string): string {
  const r = normalizeAnswer(raw);
  if (!r.ok) throw new Error(`seed answer does not normalize: ${raw}`);
  // Players' letter-less input is rejected before lookup, so such a seed could never match.
  if (!hasLetters(r.key)) throw new Error(`seed answer has no letters: ${raw}`);
  return r.key;
}

/**
 * Maps a content-package prompt to database rows. Throws when two answers (or an alias and
 * another answer) normalize to the same key, since one of them could never be matched.
 */
export function toSeedRows(prompt: SeedPrompt): SeedPromptRow {
  const owner = new Map<string, string>();
  const claim = (key: string, display: string) => {
    const existing = owner.get(key);
    if (existing !== undefined && existing !== display)
      throw new Error(`${prompt.slug}: "${key}" belongs to both ${existing} and ${display}`);
    owner.set(key, display);
  };

  const answers = prompt.answers.map((a) => {
    const matchKey = seedKey(a.display);
    if (owner.has(matchKey)) throw new Error(`${prompt.slug}: duplicate answer ${a.display}`);
    claim(matchKey, a.display);
    return { display: a.display, matchKey, priorShare: a.prior, aliases: a.aliases ?? [] };
  });

  return {
    slug: prompt.slug,
    textAr: prompt.textAr,
    category: prompt.category,
    difficulty: prompt.difficulty,
    letterRule: prompt.letterRule ?? null,
    validitySource: prompt.validitySource,
    answers: answers.map(({ aliases, ...a }) => {
      const aliasKeys = new Set<string>();
      for (const alias of aliases) {
        const key = seedKey(alias);
        claim(key, a.display);
        if (key !== a.matchKey) aliasKeys.add(key);
      }
      return { ...a, aliasKeys: [...aliasKeys] };
    }),
  };
}
