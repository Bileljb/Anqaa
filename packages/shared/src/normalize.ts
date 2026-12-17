/**
 * Arabic-aware answer normalization (PROJECT_SPEC §8.1).
 *
 * `normalizeAnswer` turns raw player input into a `matchKey` used for counting and matching.
 * The display form is kept separately (`displayForm`) and is never derived from the key.
 */

export const MAX_INPUT_CHARS = 64;
export const MAX_WORDS = 8;
/** Minimum letters left after removing a leading ال for the article to be stripped. */
const ARTICLE_MIN_REMAINDER = 3;

/** Words (already folded) whose leading ال must never be stripped. */
export const ARTICLE_EXCEPTIONS: ReadonlySet<string> = new Set(['الله']);

export type NormalizeFailure = 'empty' | 'too_long' | 'too_many_words';
export type NormalizeResult = { ok: true; key: string } | { ok: false; reason: NormalizeFailure };

const LETTER_FOLDS: Record<string, string> = {
  أ: 'ا',
  إ: 'ا',
  آ: 'ا',
  ٱ: 'ا', // alef wasla
  ى: 'ي',
  ة: 'ه',
  ؤ: 'و',
  ئ: 'ي',
  ک: 'ك', // Persian kaf
  ی: 'ي', // Persian yeh
  ہ: 'ه', // Urdu heh goal
  ھ: 'ه', // heh doachashmee
  ۀ: 'ه',
};
const LETTER_FOLD_RE = new RegExp(`[${Object.keys(LETTER_FOLDS).join('')}]`, 'g');

const TATWEEL_RE = /\u0640/g;
// Tashkeel U+064B–U+065F, superscript alef U+0670, Quranic annotation marks U+06D6–U+06ED.
const ARABIC_DIACRITICS_RE = /[\u064B-\u065F\u0670\u06D6-\u06ED]/g;
// Zero-width and bidi control characters (ZWSP..RLM, LRE..RLO, LRI..PDI, BOM, ALM).
const INVISIBLES_RE = /[\u200B-\u200F\u202A-\u202E\u2066-\u2069\uFEFF\u061C]/g;
const APOSTROPHES_RE = /['’‘`ʼ]/g;
const NON_WORD_RE = /[^\p{L}\p{N}\s]/gu;
const COMBINING_MARKS_RE = /\p{M}/gu;
const WHITESPACE_RE = /\s+/g;
// Runs of yeh or waw, after folding (so ئ/ى/ؤ join them): «سوسييداد», «داوود».
const REPEATED_YEH_WAW_RE = /([يو])\1+/g;

/**
 * Collapses repeated ي and و to one. The last step of `normalizeAnswer`, so applying it to a
 * key stored under the older rules gives the key those rules give today; it is idempotent.
 */
export function foldKey(key: string): string {
  return key.replace(REPEATED_YEH_WAW_RE, '$1');
}

function foldDigits(s: string): string {
  return s.replace(/[\u0660-\u0669\u06F0-\u06F9]/g, (d) => {
    const code = d.charCodeAt(0);
    return String(code >= 0x06f0 ? code - 0x06f0 : code - 0x0660);
  });
}

function collapseSpaces(s: string): string {
  return s.replace(WHITESPACE_RE, ' ').trim();
}

/** Trimmed, whitespace-collapsed, NFKC form shown back to players. */
export function displayForm(raw: string): string {
  return collapseSpaces(raw.normalize('NFKC').replace(INVISIBLES_RE, ''));
}

function stripLeadingArticle(key: string): string {
  const [first, ...rest] = key.split(' ');
  if (first === undefined || !first.startsWith('ال') || ARTICLE_EXCEPTIONS.has(first)) return key;
  const remainder = first.slice(2);
  if ([...remainder].length < ARTICLE_MIN_REMAINDER) return key;
  return [remainder, ...rest].join(' ');
}

export function normalizeAnswer(raw: string): NormalizeResult {
  const display = displayForm(raw);
  if (display.length === 0) return { ok: false, reason: 'empty' };
  if ([...display].length > MAX_INPUT_CHARS) return { ok: false, reason: 'too_long' };
  if (display.split(' ').length > MAX_WORDS) return { ok: false, reason: 'too_many_words' };

  let s = display
    .replace(TATWEEL_RE, '')
    .replace(ARABIC_DIACRITICS_RE, '')
    .replace(LETTER_FOLD_RE, (ch) => LETTER_FOLDS[ch] ?? ch);
  s = foldDigits(s).toLowerCase();
  // Latin accents (é → e). Safe for Arabic: folding above already handled hamza/madda forms.
  s = s.normalize('NFD').replace(COMBINING_MARKS_RE, '').normalize('NFC');
  s = collapseSpaces(s.replace(APOSTROPHES_RE, '').replace(NON_WORD_RE, ' '));
  if (s.length === 0) return { ok: false, reason: 'empty' };

  return { ok: true, key: foldKey(stripLeadingArticle(s)) };
}

/** First letter of a key, for `letterRule` prompts (§8.2 step 6). Rule letters are folded too. */
export function matchesLetterRule(key: string, letterRule: string): boolean {
  const rule = normalizeAnswer(letterRule);
  if (!rule.ok) return true;
  return key.startsWith(rule.key[0] ?? '');
}

export type ShapeFailure = 'too_short';

/** Unknown answers need at least this many letters. */
export const MIN_LETTERS = 2;
/** Unknown Latin-only answers need at least this many characters ("vdq" passes, "ab" does not). */
export const MIN_LATIN_CHARS = 3;

const LETTER_RE = /\p{L}/gu;
const LATIN_ONLY_RE = /^\p{Script=Latin}+$/u;

/**
 * False for keys with no letters at all (digits only; emoji/punctuation-only input is already
 * `empty`). Check it before any lookup so such input can never match an answer or alias.
 */
export function hasLetters(key: string): boolean {
  return (key.match(LETTER_RE) ?? []).length > 0;
}

/**
 * Rejects keys too short to be a real answer: a single letter, or Latin-only under
 * MIN_LATIN_CHARS. Run it only on keys that are not seeded answers or aliases, so short known
 * answers (e.g. "lg") stay playable.
 */
export function answerShapeProblem(key: string): ShapeFailure | null {
  const letters = key.match(LETTER_RE) ?? [];
  if (letters.length < MIN_LETTERS) return 'too_short';
  const compact = key.replace(WHITESPACE_RE, '');
  if (LATIN_ONLY_RE.test(letters.join('')) && [...compact].length < MIN_LATIN_CHARS)
    return 'too_short';
  return null;
}
