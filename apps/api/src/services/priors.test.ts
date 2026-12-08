import { describe, expect, it } from 'vitest';
import {
  checkPriors,
  hasProblems,
  normalizePriors,
  parseCsv,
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
