import { describe, expect, it } from 'vitest';
import { parseSparql, planImport, staleAnswers, type WikidataEntity } from './wikidata';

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
          row('Q85', 'القاهرة', { links: '240', altAr: 'مصر القاهرة', labelEn: 'Cairo' }),
          row('Q85', 'القاهرة', { links: '240', altAr: 'قاهرة المعز', labelEn: 'Cairo' }),
          row('Q3825', 'الرياض', { links: '180', population: '7000000' }),
        ],
      },
    };
    expect(parseSparql(json)).toEqual([
      {
        qid: 'Q85',
        labelAr: 'القاهرة',
        sitelinks: 240,
        spellings: ['مصر القاهرة', 'Cairo', 'قاهرة المعز'],
      },
      { qid: 'Q3825', labelAr: 'الرياض', sitelinks: 180, spellings: [] },
    ]);
  });

  it('rejects results without the required variables', () => {
    expect(() => parseSparql({})).toThrow(/SPARQL/);
    expect(() => parseSparql({ results: { bindings: [{ item: { value: 'x' } }] } })).toThrow(
      /labelAr/,
    );
    expect(() => parseSparql({ results: { bindings: [row('Q1', 'القاهرة')] } })).toThrow(/links/);
    expect(() =>
      parseSparql({ results: { bindings: [row('Q1', 'القاهرة', { links: 'many' })] } }),
    ).toThrow(/sitelink count/);
  });
});

describe('planImport', () => {
  const cairo: WikidataEntity = {
    qid: 'Q85',
    labelAr: 'القاهرة',
    sitelinks: 240,
    spellings: ['Cairo'],
  };

  it('adds new answers with their spellings as aliases', () => {
    const plan = planImport([cairo], new Map(), null);
    expect(plan.answers).toEqual([
      {
        qid: 'Q85',
        display: 'القاهرة',
        matchKey: 'قاهره',
        aliasKeys: ['cairo'],
        sitelinks: 240,
        priorShare: 0.01,
      },
    ]);
  });

  it('adds only new spellings to answers the prompt already has', () => {
    const existing = new Map([['قاهره', 'قاهره']]);
    const plan = planImport([{ ...cairo, spellings: ['Cairo', 'القاهره'] }], existing, null);
    expect(plan.answers).toEqual([]);
    expect(plan.aliases).toEqual([{ aliasKey: 'cairo', matchKey: 'قاهره' }]);
  });

  it('prices a famous city above a village by sitelinks', () => {
    const plan = planImport(
      [cairo, { qid: 'Q9', labelAr: 'دير مواس', sitelinks: 3, spellings: [] }],
      new Map(),
      null,
    );
    expect(plan.answers.map((a) => a.priorShare)).toEqual([0.01, 0.0002]);
  });

  it('lists existing answers under the item label for the sitelink backfill', () => {
    const existing = new Map([
      ['قاهره', 'قاهره'],
      ['جيزه', 'قاهره'],
    ]);
    const plan = planImport(
      [cairo, { qid: 'Q3', labelAr: 'الجيزة', sitelinks: 90, spellings: [] }],
      existing,
      null,
    );
    // الجيزة is only a spelling of another answer here: its sitelinks are not that answer's.
    expect(plan.sitelinks).toEqual([{ matchKey: 'قاهره', sitelinks: 240, priorShare: 0.01 }]);
  });

  it('joins an item to the existing answer that owns one of its spellings', () => {
    const existing = new Map([['نيل', 'نيل']]);
    const plan = planImport(
      [{ qid: 'Q3392', labelAr: 'نهر النيل', sitelinks: 150, spellings: ['النيل', 'Nile'] }],
      existing,
      null,
    );
    expect(plan.answers).toEqual([]);
    expect(plan.aliases).toEqual([
      { aliasKey: 'نهر النيل', matchKey: 'نيل' },
      { aliasKey: 'nile', matchKey: 'نيل' },
    ]);
  });

  it('never reassigns a spelling and skips duplicate labels, with reasons', () => {
    const plan = planImport(
      [
        cairo,
        { qid: 'Q2', labelAr: 'القاهرة', sitelinks: 3, spellings: [] },
        { qid: 'Q3', labelAr: 'الجيزة', sitelinks: 3, spellings: ['Cairo'] },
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
        { qid: 'Q1', labelAr: 'جمل', sitelinks: 3, spellings: ['camel'] },
        { qid: 'Q2', labelAr: 'قطة', sitelinks: 3, spellings: [] },
      ],
      new Map(),
      'ج',
    );
    expect(plan.answers.map((a) => a.matchKey)).toEqual(['جمل']);
    expect(plan.skipped.map((s) => s.reason)).toEqual(['letter_rule', 'letter_rule']);
  });
});

describe('staleAnswers', () => {
  const entity = (labelAr: string, spellings: string[] = []): WikidataEntity => ({
    qid: 'Q1',
    labelAr,
    sitelinks: 10,
    spellings,
  });

  it('lists imported answers that no item names any more, by label or spelling', () => {
    const imported = new Map([
      ['قاهره', ['cairo']],
      ['شيخ عثمان', ['sheikh othman']],
      ['جيزه', ['giza']],
    ]);
    // Giza is still named, through an English spelling only.
    const entities = [entity('القاهرة'), entity('محافظة الجيزة', ['Giza'])];
    expect(staleAnswers(entities, imported, null)).toEqual(['شيخ عثمان']);
  });

  it('applies the letter rule like the import does', () => {
    const imported = new Map([['مكناس', []]]);
    expect(staleAnswers([entity('مكناس')], imported, 'م')).toEqual([]);
  });
});
