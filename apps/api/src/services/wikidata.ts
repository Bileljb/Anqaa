/**
 * Reference lists from Wikidata (PROJECT_SPEC §8.3.1, V1.11). Pure: the CLI fetches and writes.
 *
 * A query must return `?item` and `?labelAr` (the Arabic display form); any other variable whose
 * name starts with `alt` or `label` (e.g. `?altAr`, `?labelEn`, `?altEn`) is taken as another
 * spelling. Rows are grouped by item; put the most notable items first (ORDER BY), since the
 * first item to claim a spelling keeps it.
 */
import { hasLetters, matchesLetterRule, normalizeAnswer } from '@anqa/shared';

export interface WikidataEntity {
  qid: string;
  labelAr: string;
  spellings: string[];
}

interface SparqlJson {
  results?: { bindings?: Record<string, { value?: string }>[] };
}

/** Groups SPARQL JSON rows by item, keeping their order. */
export function parseSparql(json: unknown): WikidataEntity[] {
  const bindings = (json as SparqlJson)?.results?.bindings;
  if (!Array.isArray(bindings)) throw new Error('not a SPARQL JSON result');
  const byQid = new Map<string, { labelAr: string; spellings: Set<string> }>();
  for (const row of bindings) {
    const item = row['item']?.value;
    const labelAr = row['labelAr']?.value;
    if (!item || !labelAr) throw new Error('each row needs ?item and ?labelAr');
    const qid = item.slice(item.lastIndexOf('/') + 1);
    let e = byQid.get(qid);
    if (!e) byQid.set(qid, (e = { labelAr, spellings: new Set() }));
    for (const [name, cell] of Object.entries(row))
      if (name !== 'labelAr' && /^(alt|label)/.test(name) && cell.value)
        e.spellings.add(cell.value);
  }
  return [...byQid].map(([qid, e]) => ({ qid, labelAr: e.labelAr, spellings: [...e.spellings] }));
}

export interface ImportPlan {
  /** New VALID answers, with their extra spellings as alias keys. */
  answers: { qid: string; display: string; matchKey: string; aliasKeys: string[] }[];
  /** New spellings of answers the prompt already has, by that answer's match key. */
  aliases: { aliasKey: string; matchKey: string }[];
  skipped: { qid: string; text: string; reason: string }[];
}

/** A key players could match, or the reason it is unusable for this prompt. */
function keyFor(text: string, letterRule: string | null): { key: string } | { reason: string } {
  const r = normalizeAnswer(text);
  if (!r.ok) return { reason: r.reason };
  if (!hasLetters(r.key)) return { reason: 'no_letters' };
  if (letterRule && !matchesLetterRule(r.key, letterRule)) return { reason: 'letter_rule' };
  return { key: r.key };
}

/**
 * Turns entities into rows for one prompt. `existing` maps every key the prompt already resolves
 * (answers and aliases) to its answer's match key; those keys are never reassigned.
 */
export function planImport(
  entities: readonly WikidataEntity[],
  existing: ReadonlyMap<string, string>,
  letterRule: string | null,
): ImportPlan {
  const plan: ImportPlan = { answers: [], aliases: [], skipped: [] };
  /** Key → match key of the answer that owns it (existing or planned). */
  const owner = new Map(existing);
  for (const e of entities) {
    const main = keyFor(e.labelAr, letterRule);
    if ('reason' in main) {
      plan.skipped.push({ qid: e.qid, text: e.labelAr, reason: main.reason });
      continue;
    }
    const known = owner.get(main.key);
    if (known !== undefined && !existing.has(main.key)) {
      plan.skipped.push({ qid: e.qid, text: e.labelAr, reason: `same as ${known}` });
      continue;
    }
    const target = known ?? main.key;
    const aliasKeys: string[] = [];
    for (const s of e.spellings) {
      const alias = keyFor(s, letterRule);
      if ('reason' in alias) {
        plan.skipped.push({ qid: e.qid, text: s, reason: alias.reason });
        continue;
      }
      const taken = owner.get(alias.key);
      if (alias.key === main.key || taken === target) continue;
      if (taken !== undefined) {
        plan.skipped.push({ qid: e.qid, text: s, reason: `belongs to ${taken}` });
        continue;
      }
      owner.set(alias.key, target);
      aliasKeys.push(alias.key);
    }
    if (known === undefined) {
      owner.set(main.key, main.key);
      plan.answers.push({ qid: e.qid, display: e.labelAr, matchKey: main.key, aliasKeys });
    } else for (const aliasKey of aliasKeys) plan.aliases.push({ aliasKey, matchKey: target });
  }
  return plan;
}
