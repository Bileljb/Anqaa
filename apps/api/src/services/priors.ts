/**
 * Cold-start priors without an LLM (PROJECT_SPEC §8.4; owner decision 2026-12-08). Priors are
 * hand estimates, reviewed as a CSV: export, edit, check, import. Pure: the CLI does the I/O.
 */

export interface PriorRow {
  slug: string;
  matchKey: string;
  display: string;
  /** Estimated share of all answers, 0..1; null when missing. */
  priorShare: number | null;
}

const HEADER = ['slug', 'matchKey', 'display', 'priorShare'] as const;
/** A prompt's priors may sum to less than 1 (unlisted answers) but never more. */
const MAX_SUM = 1;

function cell(value: string): string {
  return /[",\n\r]/.test(value) ? `"${value.replace(/"/g, '""')}"` : value;
}

/** CSV with a UTF-8 BOM so spreadsheet apps show Arabic correctly. */
export function toCsv(rows: readonly PriorRow[]): string {
  const lines = rows.map((r) =>
    [r.slug, r.matchKey, r.display, r.priorShare === null ? '' : String(r.priorShare)]
      .map(cell)
      .join(','),
  );
  return `\uFEFF${[HEADER.join(','), ...lines].join('\n')}\n`;
}

/** Splits CSV text into records (RFC 4180 quoting). */
function records(text: string): string[][] {
  const out: string[][] = [];
  let row: string[] = [];
  let field = '';
  let quoted = false;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i]!;
    if (quoted) {
      if (ch === '"' && text[i + 1] === '"') {
        field += '"';
        i++;
      } else if (ch === '"') quoted = false;
      else field += ch;
    } else if (ch === '"') quoted = true;
    else if (ch === ',') {
      row.push(field);
      field = '';
    } else if (ch === '\n' || ch === '\r') {
      if (ch === '\r' && text[i + 1] === '\n') i++;
      row.push(field);
      out.push(row);
      row = [];
      field = '';
    } else field += ch;
  }
  if (field !== '' || row.length > 0) out.push([...row, field]);
  return out.filter((r) => r.some((f) => f.trim() !== ''));
}

/** Parses an exported (and hand-edited) CSV. Throws with every problem found. */
export function parseCsv(text: string): PriorRow[] {
  const [header, ...body] = records(text.replace(/^\uFEFF/, ''));
  if (!header || header.join(',') !== HEADER.join(','))
    throw new Error(`expected header ${HEADER.join(',')}`);
  const errors: string[] = [];
  const rows = body.map((f, i) => {
    const line = i + 2;
    if (f.length !== HEADER.length) errors.push(`line ${line}: expected ${HEADER.length} fields`);
    const [slug = '', matchKey = '', display = '', prior = ''] = f;
    let priorShare: number | null = null;
    if (prior.trim() !== '') {
      priorShare = Number(prior.trim().replace(',', '.'));
      if (!Number.isFinite(priorShare) || priorShare < 0 || priorShare > 1) {
        errors.push(`line ${line}: priorShare must be a number from 0 to 1, got "${prior}"`);
        priorShare = null;
      }
    }
    if (slug === '' || matchKey === '') errors.push(`line ${line}: slug and matchKey are required`);
    return { slug, matchKey, display, priorShare };
  });
  if (errors.length > 0) throw new Error(`invalid priors CSV:\n  ${errors.join('\n  ')}`);
  return rows;
}

export interface PromptPriorReport {
  slug: string;
  answers: number;
  missing: string[];
  sum: number;
}

/** Per-prompt summary; a prompt has a problem when answers lack a prior or the sum exceeds 1. */
export function checkPriors(rows: readonly PriorRow[]): PromptPriorReport[] {
  const bySlug = new Map<string, PromptPriorReport>();
  for (const r of rows) {
    let rep = bySlug.get(r.slug);
    if (!rep) bySlug.set(r.slug, (rep = { slug: r.slug, answers: 0, missing: [], sum: 0 }));
    rep.answers++;
    if (r.priorShare === null) rep.missing.push(r.display || r.matchKey);
    else rep.sum += r.priorShare;
  }
  return [...bySlug.values()];
}

export function hasProblems(rep: PromptPriorReport): boolean {
  return rep.missing.length > 0 || rep.sum > MAX_SUM + 1e-9;
}

/** Scales each prompt whose priors sum above 1 down to exactly 1; others are unchanged. */
export function normalizePriors(rows: readonly PriorRow[]): PriorRow[] {
  const sums = new Map(checkPriors(rows).map((r) => [r.slug, r.sum]));
  return rows.map((r) => {
    const sum = sums.get(r.slug)!;
    if (r.priorShare === null || sum <= MAX_SUM) return r;
    return { ...r, priorShare: Math.round((r.priorShare / sum) * 1e6) / 1e6 };
  });
}
