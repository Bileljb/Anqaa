import { matchesLetterRule, normalizeAnswer, tierForShare } from '@anqa/shared';
import { describe, expect, it } from 'vitest';
import { PROMPT_BANK } from './bank';
import { LONG_TAIL, LONG_TAIL_EXEMPT } from './long-tail';

/** §10.3: a CLOSED_LIST prompt needs this many answers before it can be approved. */
const MIN_CLOSED_LIST = 30;

function key(raw: string): string {
  const r = normalizeAnswer(raw);
  if (!r.ok) throw new Error(`seed does not normalize: ${raw}`);
  return r.key;
}

describe.each(PROMPT_BANK)('seed prompt $slug', (prompt) => {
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

  it('can pass the approval gate', () => {
    if (prompt.validitySource !== 'CLOSED_LIST') return;
    // The 7 V0 prompts predate the gate (dev override --allow-short-list).
    if (['arab-city', 'phone-brand', 'hot-drink', 'animal-jeem'].includes(prompt.slug)) return;
    expect(prompt.answers.length).toBeGreaterThanOrEqual(MIN_CLOSED_LIST);
  });
});

describe('long tail (§8.4)', () => {
  it('gives every seeded prompt at least 10 long-tail answers, or a reason it cannot', () => {
    for (const p of PROMPT_BANK) {
      const tail = LONG_TAIL[p.slug]?.length ?? 0;
      expect(tail >= 10 || p.slug in LONG_TAIL_EXEMPT, `${p.slug}: ${tail} long-tail answers`).toBe(
        true,
      );
    }
  });

  it('only names seeded prompts', () => {
    const slugs = new Set(PROMPT_BANK.map((p) => p.slug));
    for (const slug of [...Object.keys(LONG_TAIL), ...Object.keys(LONG_TAIL_EXEMPT)])
      expect(slugs.has(slug), slug).toBe(true);
  });

  it('keeps long-tail priors at the 0.0002 floor or between 0.0003 and 0.005', () => {
    for (const [slug, answers] of Object.entries(LONG_TAIL))
      for (const a of answers)
        expect(
          a.prior === 0.0002 || (a.prior >= 0.0003 && a.prior <= 0.005),
          `${slug}: ${a.display} ${a.prior}`,
        ).toBe(true);
  });

  it('puts 2–3 answers per prompt at the floor, so legend is reachable on day one', () => {
    for (const [slug, answers] of Object.entries(LONG_TAIL)) {
      const floor = answers.filter((a) => a.prior === 0.0002);
      expect(floor.length >= 2 && floor.length <= 3, `${slug}: ${floor.length}`).toBe(true);
      for (const a of floor) expect(tierForShare(a.prior), `${slug}: ${a.display}`).toBe('legend');
    }
  });
});

it('has unique slugs and prompt texts', () => {
  expect(new Set(PROMPT_BANK.map((p) => p.slug)).size).toBe(PROMPT_BANK.length);
  expect(new Set(PROMPT_BANK.map((p) => p.textAr)).size).toBe(PROMPT_BANK.length);
});

it('knows Real Sociedad under the spellings players type', () => {
  const club = PROMPT_BANK.find((p) => p.slug === 'football-club')!;
  const keys = new Map(
    club.answers.flatMap((a) => [a.display, ...(a.aliases ?? [])].map((s) => [key(s), a.display])),
  );
  for (const input of ['ريال سوسيداد', 'ريال سوسييداد', 'سوسيداد', 'Real Sociedad'])
    expect(keys.get(key(input)), input).toBe('ريال سوسيداد');
});
