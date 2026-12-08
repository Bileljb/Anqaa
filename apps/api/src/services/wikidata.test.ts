import { describe, expect, it } from 'vitest';
import { parseSparql, planImport, type WikidataEntity } from './wikidata';

const row = (qid: string, labelAr: string, extra: Record<string, string> = {}) => ({
  item: { value: `http://www.wikidata.org/entity/${qid}` },
  labelAr: { value: labelAr },
  ...Object.fromEntries(Object.entries(extra).map(([k, v]) => [k, { value: v }])),
});

describe('parseSparql', () => {
  it('groups rows by item and collects alt/label spellings', () => {
    const json = {
      results: {
        bindings: [
          row('Q85', 'القاهرة', { altAr: 'مصر القاهرة', labelEn: 'Cairo' }),
          row('Q85', 'القاهرة', { altAr: 'قاهرة المعز', labelEn: 'Cairo' }),
          row('Q3825', 'الرياض', { population: '7000000' }),
        ],
      },
    };
    expect(parseSparql(json)).toEqual([
      { qid: 'Q85', labelAr: 'القاهرة', spellings: ['مصر القاهرة', 'Cairo', 'قاهرة المعز'] },
      { qid: 'Q3825', labelAr: 'الرياض', spellings: [] },
    ]);
  });

  it('rejects results without the required variables', () => {
    expect(() => parseSparql({})).toThrow(/SPARQL/);
    expect(() => parseSparql({ results: { bindings: [{ item: { value: 'x' } }] } })).toThrow(
      /labelAr/,
    );
  });
});

describe('planImport', () => {
  const cairo: WikidataEntity = { qid: 'Q85', labelAr: 'القاهرة', spellings: ['Cairo'] };

  it('adds new answers with their spellings as aliases', () => {
    const plan = planImport([cairo], new Map(), null);
    expect(plan.answers).toEqual([
      { qid: 'Q85', display: 'القاهرة', matchKey: 'قاهره', aliasKeys: ['cairo'] },
    ]);
  });

  it('adds only new spellings to answers the prompt already has', () => {
    const existing = new Map([['قاهره', 'قاهره']]);
    const plan = planImport([{ ...cairo, spellings: ['Cairo', 'القاهره'] }], existing, null);
    expect(plan.answers).toEqual([]);
    expect(plan.aliases).toEqual([{ aliasKey: 'cairo', matchKey: 'قاهره' }]);
  });

  it('never reassigns a spelling and skips duplicate labels, with reasons', () => {
    const plan = planImport(
      [
        cairo,
        { qid: 'Q2', labelAr: 'القاهرة', spellings: [] },
        { qid: 'Q3', labelAr: 'الجيزة', spellings: ['Cairo'] },
      ],
      new Map(),
      null,
    );
    expect(plan.answers.map((a) => a.qid)).toEqual(['Q85', 'Q3']);
    expect(plan.answers[1]!.aliasKeys).toEqual([]);
    expect(plan.skipped).toEqual([
      { qid: 'Q2', text: 'القاهرة', reason: 'same as قاهره' },
      { qid: 'Q3', text: 'Cairo', reason: 'belongs to قاهره' },
    ]);
  });

  it('applies the letter rule to answers and spellings', () => {
    const plan = planImport(
      [
        { qid: 'Q1', labelAr: 'جمل', spellings: ['camel'] },
        { qid: 'Q2', labelAr: 'قطة', spellings: [] },
      ],
      new Map(),
      'ج',
    );
    expect(plan.answers).toEqual([{ qid: 'Q1', display: 'جمل', matchKey: 'جمل', aliasKeys: [] }]);
    expect(plan.skipped.map((s) => s.reason)).toEqual(['letter_rule', 'letter_rule']);
  });
});
