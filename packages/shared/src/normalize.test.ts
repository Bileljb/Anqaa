import { describe, expect, it } from 'vitest';
import {
  answerShapeProblem,
  displayForm,
  foldKey,
  hasLetters,
  matchesLetterRule,
  normalizeAnswer,
} from './normalize';

function key(raw: string): string {
  const r = normalizeAnswer(raw);
  if (!r.ok) throw new Error(`expected ok for ${JSON.stringify(raw)}, got ${r.reason}`);
  return r.key;
}

describe('normalizeAnswer — spec §15 fixtures', () => {
  const same: [string, string][] = [
    ['أحمد', 'احمد'],
    ['الإسكندرية', 'اسكندرية'],
    ['مدرسة', 'مدرسه'],
    ['مِصْر', 'مصر'],
    ['القاهرة', 'قاهرة'],
    ['٣٠٠', '300'],
    ['كتاب', 'کتاب'], // Persian kaf
  ];
  it.each(same)('%s ≡ %s', (a, b) => {
    expect(key(a)).toBe(key(b));
  });

  const different: [string, string][] = [
    ['مدرسة', 'مدرس'],
    ['علم', 'عالم'],
  ];
  it.each(different)('%s ≠ %s', (a, b) => {
    expect(key(a)).not.toBe(key(b));
  });
});

describe('normalizeAnswer — details', () => {
  it('strips tatweel, zero-width and bidi marks', () => {
    expect(key('م\u0640\u0640\u0640صر')).toBe('مصر');
    expect(key('\u200Fمصر\u200B')).toBe('مصر');
  });

  it('collapses whitespace and strips punctuation/emoji', () => {
    expect(key('  ورق   عنب!! 🍇 ')).toBe('ورق عنب');
    expect(key('Coca-Cola')).toBe(key('coca cola'));
    expect(key("McDonald's")).toBe('mcdonalds');
  });

  it('folds Persian digits, alef maqsura, hamza seats and Urdu heh', () => {
    expect(key('۱۲۳')).toBe('123');
    expect(key('مستشفى')).toBe(key('مستشفي'));
    expect(key('مؤمن')).toBe(key('مومن'));
    expect(key('هيئة')).toBe(key('هييه'));
    expect(key('ہلال')).toBe(key('هلال'));
  });

  it('unifies alef forms, taa marbuta and alef maqsura', () => {
    expect(key('أحمد')).toBe('احمد');
    expect(key('إسبانيا')).toBe(key('اسبانيا'));
    expect(key('آسيا')).toBe(key('اسيا'));
    expect(key('سوسة')).toBe(key('سوسه'));
    expect(key('مصطفى')).toBe(key('مصطفي'));
  });

  it('collapses repeated yeh and waw', () => {
    expect(key('ريال سوسييداد')).toBe(key('ريال سوسيداد'));
    expect(key('ريال سوسيييداد')).toBe('ريال سوسيداد');
    expect(key('داوود')).toBe(key('داود'));
    expect(key('طاووس')).toBe('طاوس');
    // Hamza seats fold to ي/و first, then join the run.
    expect(key('كهربائي')).toBe('كهرباي');
    expect(key('بؤونة')).toBe(key('بونه'));
    // Other doubled letters stay.
    expect(key('مكة')).toBe('مكه');
    expect(key('عباس')).not.toBe(key('عبس'));
  });
});

describe('foldKey', () => {
  it('maps a key stored under the older rules to the key normalizeAnswer gives now', () => {
    expect(foldKey('ريال سوسييداد')).toBe(key('ريال سوسييداد'));
    expect(foldKey('حطييه')).toBe(key('الحطيئة'));
  });

  it('is idempotent', () => {
    expect(foldKey(foldKey('فييينا'))).toBe(foldKey('فييينا'));
  });

  it('lowercases Latin and folds Latin accents', () => {
    expect(key('Samsung')).toBe('samsung');
    expect(key('Café')).toBe('cafe');
  });

  it('strips a leading article only when ≥ 3 letters remain', () => {
    expect(key('الرياض')).toBe('رياض');
    expect(key('الفل')).toBe('الفل'); // remainder "فل" is too short
  });

  it('only strips the article from the first word', () => {
    expect(key('البحر الأحمر')).toBe('بحر الاحمر');
  });

  it('keeps article exceptions', () => {
    expect(key('الله')).toBe('الله');
  });

  it('rejects empty, too long and too many words', () => {
    expect(normalizeAnswer('   ')).toEqual({ ok: false, reason: 'empty' });
    expect(normalizeAnswer('!!!')).toEqual({ ok: false, reason: 'empty' });
    expect(normalizeAnswer('ا'.repeat(65))).toEqual({ ok: false, reason: 'too_long' });
    expect(normalizeAnswer('ا'.repeat(64)).ok).toBe(true);
    expect(normalizeAnswer('a b c d e f g h i')).toEqual({ ok: false, reason: 'too_many_words' });
  });
});

describe('displayForm', () => {
  it('keeps the article and letters, trims and collapses', () => {
    expect(displayForm('  القاهرة   الجديدة ')).toBe('القاهرة الجديدة');
  });
});

describe('matchesLetterRule', () => {
  it('matches after folding and article stripping', () => {
    expect(matchesLetterRule(key('الجمل'), 'ج')).toBe(true);
    expect(matchesLetterRule(key('أسد'), 'ا')).toBe(true);
    expect(matchesLetterRule(key('قط'), 'ج')).toBe(false);
  });
});

describe('hasLetters', () => {
  it.each(['123', '٣٠٠', '۱۲', '12 34'])('is false for %s', (raw) => {
    expect(hasLetters(key(raw))).toBe(false);
  });

  it.each(['f', 'ج', 'f1x', 'iphone 15'])('is true for %s', (raw) => {
    expect(hasLetters(key(raw))).toBe(true);
  });

  it('never sees emoji-only or punctuation-only input: it normalizes to empty', () => {
    for (const raw of ['', '😀🔥', '!!!', '🪶 ؟']) {
      expect(normalizeAnswer(raw)).toEqual({ ok: false, reason: 'empty' });
    }
  });
});

describe('answerShapeProblem', () => {
  it.each(['f', 'j', 'ج', 'ab', 'a b'])('rejects %s as too short', (raw) => {
    expect(answerShapeProblem(key(raw))).toBe('too_short');
  });

  it.each(['vdq', 'vfqj', 'جو', 'شاي', 'f1x'])('lets %s through', (raw) => {
    expect(answerShapeProblem(key(raw))).toBeNull();
  });
});
