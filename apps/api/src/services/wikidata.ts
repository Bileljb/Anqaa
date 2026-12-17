/**
 * Reference lists from Wikidata (PROJECT_SPEC §8.3.1, V1.11). Pure: the CLI fetches and writes.
 *
 * A query must return `?item`, `?labelAr` (the Arabic display form) and `?links` (the item's
 * Wikipedia sitelink count, `?item wikibase:sitelinks ?links`), which sets the answer's prior
 * (§8.4). Any other variable whose name starts with `alt` or `label` (e.g. `?altAr`, `?labelEn`,
 * `?altEn`) is taken as another spelling. Rows are grouped by item; put the most notable items
 * first (ORDER BY), since the first item to claim a spelling keeps it.
 */
import { hasLetters, matchesLetterRule, normalizeAnswer, priorFromSitelinks } from '@anqa/shared';

export interface WikidataEntity {
  qid: string;
  labelAr: string;
  sitelinks: number;
  spellings: string[];
}

interface SparqlJson {
  results?: { bindings?: Record<string, { value?: string }>[] };
}

/** Groups SPARQL JSON rows by item, keeping their order. */
export function parseSparql(json: unknown): WikidataEntity[] {
  const bindings = (json as SparqlJson)?.results?.bindings;
  if (!Array.isArray(bindings)) throw new Error('not a SPARQL JSON result');
  const byQid = new Map<string, { labelAr: string; sitelinks: number; spellings: Set<string> }>();
  for (const row of bindings) {
    const item = row['item']?.value;
    const labelAr = row['labelAr']?.value;
    const links = row['links']?.value;
    if (!item || !labelAr || links === undefined)
      throw new Error('each row needs ?item, ?labelAr and ?links (wikibase:sitelinks)');
    const sitelinks = Number(links);
    if (!Number.isInteger(sitelinks) || sitelinks < 0)
      throw new Error(`?links must be a sitelink count, got "${links}"`);
    const qid = item.slice(item.lastIndexOf('/') + 1);
    let e = byQid.get(qid);
    if (!e) byQid.set(qid, (e = { labelAr, sitelinks, spellings: new Set() }));
    for (const [name, cell] of Object.entries(row))
      if (name !== 'labelAr' && /^(alt|label)/.test(name) && cell.value)
        e.spellings.add(cell.value);
  }
  return [...byQid].map(([qid, e]) => ({
    qid,
    labelAr: e.labelAr,
    sitelinks: e.sitelinks,
    spellings: [...e.spellings],
  }));
}

export interface ImportPlan {
  /** New VALID answers, with their extra spellings as alias keys and a prior from sitelinks. */
  answers: {
    qid: string;
    display: string;
    matchKey: string;
    aliasKeys: string[];
    sitelinks: number;
    priorShare: number;
  }[];
  /** New spellings of answers the prompt already has, by that answer's match key. */
  aliases: { aliasKey: string; matchKey: string }[];
  /**
   * Sitelinks for answers the prompt already has under the item's own label. Applied only to
   * WIKIDATA answers without sitelinks (imported before §8.4 used them); never changes a prior
   * someone set by hand.
   */
  sitelinks: { matchKey: string; sitelinks: number; priorShare: number }[];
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

/** The match key of the first existing answer that owns one of these spellings, if any. */
function linkedAnswer(
  spellings: readonly string[],
  existing: ReadonlyMap<string, string>,
  letterRule: string | null,
): string | undefined {
  for (const s of spellings) {
    const k = keyFor(s, letterRule);
    if ('key' in k && existing.has(k.key)) return existing.get(k.key);
  }
  return undefined;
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
  const plan: ImportPlan = { answers: [], aliases: [], sitelinks: [], skipped: [] };
  /** Key → match key of the answer that owns it (existing or planned). */
  const owner = new Map(existing);
  for (const e of entities) {
    const main = keyFor(e.labelAr, letterRule);
    if ('reason' in main) {
      plan.skipped.push({ qid: e.qid, text: e.labelAr, reason: main.reason });
      continue;
    }
    let known = owner.get(main.key);
    if (known !== undefined && !existing.has(main.key)) {
      plan.skipped.push({ qid: e.qid, text: e.labelAr, reason: `same as ${known}` });
      continue;
    }
    const priorShare = priorFromSitelinks(e.sitelinks);
    if (known === main.key)
      plan.sitelinks.push({ matchKey: known, sitelinks: e.sitelinks, priorShare });
    // «نهر النيل» is the seeded «النيل»: an item whose spelling an existing answer already owns
    // joins that answer, and its own label becomes another spelling of it.
    if (known === undefined) known = linkedAnswer(e.spellings, existing, letterRule);
    const target = known ?? main.key;
    if (main.key !== target && !owner.has(main.key)) {
      owner.set(main.key, target);
      plan.aliases.push({ aliasKey: main.key, matchKey: target });
    }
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
      plan.answers.push({
        qid: e.qid,
        display: e.labelAr,
        matchKey: main.key,
        aliasKeys,
        sitelinks: e.sitelinks,
        priorShare,
      });
    } else for (const aliasKey of aliasKeys) plan.aliases.push({ aliasKey, matchKey: target });
  }
  return plan;
}

/**
 * Match keys of WIKIDATA answers that no item of the query names any more, by label or spelling:
 * a tightened query (`arab-city` without neighbourhoods) leaves them behind. `imported` maps each
 * WIKIDATA answer's match key to its alias keys.
 */
export function staleAnswers(
  entities: readonly WikidataEntity[],
  imported: ReadonlyMap<string, readonly string[]>,
  letterRule: string | null,
): string[] {
  const named = new Set<string>();
  for (const e of entities)
    for (const text of [e.labelAr, ...e.spellings]) {
      const k = keyFor(text, letterRule);
      if ('key' in k) named.add(k.key);
    }
  return [...imported]
    .filter(([matchKey, aliases]) => !named.has(matchKey) && !aliases.some((a) => named.has(a)))
    .map(([matchKey]) => matchKey);
}
