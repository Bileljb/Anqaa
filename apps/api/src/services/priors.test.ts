import { describe, expect, it } from 'vitest';
import {
  checkPriors,
  hasProblems,
  normalizePriors,
  parseCsv,
  scaleSitelinkPriors,
  toCsv,
  type PriorRow,
} from './priors';

const rows: PriorRow[] = [
  { slug: 'arab-city', matchKey: 'القاهره', display: 'القاهرة', priorShare: 0.12 },
  { slug: 'arab-city', matchKey: 'دبي', display: 'دبي، الإمارات', priorShare: 0.08 },
  { slug: 'phone-brand', matchKey: 'lg', display: 'إل "جي", كوريا', priorShare: null },
];

describe('priors CSV', () => {
  it('round-trips Arabic, quotes, commas and empty priors', () => {
    const csv = toCsv(rows);
    expect(csv.startsWith('\uFEFFslug,matchKey,display,priorShare\n')).toBe(true);
    expect(parseCsv(csv)).toEqual(rows);
  });

  it('accepts CRLF line ends and a decimal comma from spreadsheet apps', () => {
    const csv = 'slug,matchKey,display,priorShare\r\narab-city,دبي,دبي,"0,05"\r\n\r\n';
    expect(parseCsv(csv)).toEqual([
      { slug: 'arab-city', matchKey: 'دبي', display: 'دبي', priorShare: 0.05 },
    ]);
  });

  it('reports bad headers and values', () => {
    expect(() => parseCsv('a,b\n')).toThrow(/header/);
    expect(() =>
      parseCsv('slug,matchKey,display,priorShare\narab-city,دبي,دبي,1.5\n,x,x,0.1\n'),
    ).toThrow(/line 2[\s\S]*line 3/);
  });
});

describe('checkPriors / normalizePriors', () => {
  it('flags missing priors and sums above 1', () => {
    const report = checkPriors([
      ...rows,
      { slug: 'arab-city', matchKey: 'x', display: 'x', priorShare: 0.9 },
    ]);
    const city = report.find((r) => r.slug === 'arab-city')!;
    expect(city.sum).toBeCloseTo(1.1);
    expect(hasProblems(city)).toBe(true);
    const phone = report.find((r) => r.slug === 'phone-brand')!;
    expect(phone.missing).toEqual(['إل "جي", كوريا']);
    expect(hasProblems(phone)).toBe(true);
  });

  it('scales only prompts above 1 down to 1', () => {
    const input: PriorRow[] = [
      { slug: 'a', matchKey: '1', display: '1', priorShare: 0.8 },
      { slug: 'a', matchKey: '2', display: '2', priorShare: 0.8 },
      { slug: 'b', matchKey: '1', display: '1', priorShare: 0.3 },
    ];
    const out = normalizePriors(input);
    expect(out.map((r) => r.priorShare)).toEqual([0.5, 0.5, 0.3]);
    expect(checkPriors(out).every((r) => !hasProblems(r))).toBe(true);
  });
});

describe('scaleSitelinkPriors (§8.4)', () => {
  const sum = (xs: readonly number[]) => xs.reduce((s, x) => s + x, 0);

  it('leaves priors that fit unchanged, but caps them at 0.01', () => {
    expect(scaleSitelinkPriors([0.02, 0.003, 0.0002], 0.5)).toEqual([0.01, 0.003, 0.0002]);
  });

  it('scales a long list into what the other priors leave, keeping the order', () => {
    const raw = [...Array(20).fill(0.01), ...Array(200).fill(0.001)];
    const out = scaleSitelinkPriors(raw, 0.9);
    expect(sum(out) + 0.9).toBeLessThanOrEqual(1);
    expect(sum(out) + 0.9).toBeGreaterThan(0.9999);
    expect(out[0]! / out[20]!).toBeCloseTo(10, 1);
  });

  it('holds answers at the 0.0002 floor and gives the rest what is left', () => {
    // 0.03 + 0.09 at the floor needs 0.12; 0.1 is left, so the three top answers share 0.01.
    const raw = [0.01, 0.01, 0.01, ...Array(450).fill(0.0002)];
    const out = scaleSitelinkPriors(raw, 0.9);
    expect(out.slice(3).every((p) => p === 0.0002)).toBe(true);
    expect(out[0]).toBeCloseTo(0.01 / 3, 6);
    expect(sum(out) + 0.9).toBeLessThanOrEqual(1 + 1e-12);
  });

  it('puts everything at the floor when even the floor does not fit', () => {
    expect(scaleSitelinkPriors([0.01, 0.008], 0.9999)).toEqual([0.0002, 0.0002]);
  });
});
