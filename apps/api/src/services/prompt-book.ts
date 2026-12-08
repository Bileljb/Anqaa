import type { SeedPrompt } from '@anqa/content';
import { hasLetters, normalizeAnswer, type Validity } from '@anqa/shared';

export interface Canonical {
  id: string;
  display: string;
  key: string;
  validity: Validity;
  priorShare?: number | undefined;
}

/** Minimum observed count before a player-created answer becomes a typo-correction target (§8.2). */
const CORRECTION_MIN_COUNT = 5;

function keyOf(raw: string): string {
  const r = normalizeAnswer(raw);
  if (!r.ok) throw new Error(`seed answer does not normalize: ${raw}`);
  // Players' letter-less input is rejected before lookup, so such a seed could never match.
  if (!hasLetters(r.key)) throw new Error(`seed answer has no letters: ${raw}`);
  return r.key;
}

/**
 * Canonical answers, aliases and live counts for one prompt of one day.
 * In-memory stand-in for CanonicalAnswer / AnswerAlias / AnswerCount (V1 moves this to Postgres + Redis).
 */
export class PromptBook {
  readonly position: number;
  readonly prompt: SeedPrompt;
  private readonly byId = new Map<string, Canonical>();
  private readonly idByKey = new Map<string, string>();
  private readonly counts = new Map<string, number>();
  private nextId = 1;
  total = 0;

  constructor(prompt: SeedPrompt, position: number) {
    this.prompt = prompt;
    this.position = position;
    for (const answer of prompt.answers) {
      const c = this.create(answer.display, keyOf(answer.display), 'VALID', answer.prior);
      for (const alias of answer.aliases ?? []) this.idByKey.set(keyOf(alias), c.id);
    }
  }

  lookup(key: string): Canonical | undefined {
    const id = this.idByKey.get(key);
    return id === undefined ? undefined : this.byId.get(id);
  }

  get(id: string): Canonical | undefined {
    return this.byId.get(id);
  }

  create(display: string, key: string, validity: Validity, priorShare?: number): Canonical {
    const c: Canonical = {
      id: `${this.position}-${this.nextId++}`,
      display,
      key,
      validity,
      priorShare,
    };
    this.byId.set(c.id, c);
    this.idByKey.set(key, c.id);
    return c;
  }

  /** Makes `key` a VALID answer, adding it if the book does not have it yet. */
  promote(display: string, key: string): Canonical {
    const c = this.lookup(key);
    if (!c) return this.create(display, key, 'VALID');
    c.validity = 'VALID';
    return c;
  }

  count(id: string): number {
    return this.counts.get(id) ?? 0;
  }

  /** Increment first, then score (§8.5). Returns the new count. */
  increment(id: string): number {
    const next = this.count(id) + 1;
    this.counts.set(id, next);
    this.total += 1;
    return next;
  }

  /** Seeded answers plus well-established player answers, most popular first. */
  correctionCandidates(): Canonical[] {
    return [...this.byId.values()]
      .filter((c) => c.validity !== 'INVALID')
      .filter((c) => c.priorShare !== undefined || this.count(c.id) >= CORRECTION_MIN_COUNT)
      .sort((a, b) => this.popularity(b) - this.popularity(a));
  }

  /** Most-chosen answers by real counts (priors excluded), excluding `isHidden` ones. */
  top(n: number, isHidden: (c: Canonical) => boolean): { display: string; count: number }[] {
    return [...this.counts.entries()]
      .map(([id, count]) => ({ c: this.byId.get(id)!, count }))
      .filter(({ c, count }) => count > 0 && !isHidden(c))
      .sort((a, b) => b.count - a.count)
      .slice(0, n)
      .map(({ c, count }) => ({ display: c.display, count }));
  }

  private popularity(c: Canonical): number {
    return this.count(c.id) + (c.priorShare ?? 0) * 1000;
  }
}
