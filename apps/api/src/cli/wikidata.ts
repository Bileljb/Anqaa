/**
 * Builds a prompt's reference list from Wikidata (V1.11, PROJECT_SPEC §8.3.1): runs a SPARQL
 * query (see packages/content/wikidata/*.rq for the expected variables) and adds the results as
 * VALID answers (source WIKIDATA, prior from sitelinks, §8.4) and aliases. Existing answers and
 * spellings are never changed, except that WIKIDATA answers imported without sitelinks get them.
 * `--prune` also deletes WIKIDATA answers the query no longer names (never one a player gave).
 * Run with `pnpm --filter @anqa/api wikidata <slug> <query.rq> [--prune] [--dry-run out.csv]`.
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { parseArgs } from 'node:util';
import { applyImport, promptKeys, pruneAnswers, wikidataAnswers } from '../db/admin';
import { createDb, type Db } from '../db/client';
import { loadEnvFiles } from '../env';
import { parseSparql, planImport, staleAnswers, type ImportPlan } from '../services/wikidata';

const ENDPOINT = 'https://query.wikidata.org/sparql';
const USAGE = 'usage: wikidata <slug> <query.rq> [--prune] [--dry-run out.csv]';

async function query(sparql: string): Promise<unknown> {
  const res = await fetch(`${ENDPOINT}?query=${encodeURIComponent(sparql)}`, {
    headers: {
      accept: 'application/sparql-results+json',
      // Wikimedia asks automated clients to identify themselves.
      'user-agent': `AnqaContentImport/1.0 (${process.env['PUBLIC_BASE_URL'] || 'local dev'})`,
    },
    signal: AbortSignal.timeout(90_000),
  });
  if (!res.ok)
    throw new Error(`Wikidata answered ${res.status}: ${(await res.text()).slice(0, 300)}`);
  return res.json();
}

function csv(plan: ImportPlan, stale: readonly string[]): string {
  const cell = (v: string) => (/[",\n]/.test(v) ? `"${v.replace(/"/g, '""')}"` : v);
  const lines = [
    ...plan.answers.map((a) => [
      'new answer',
      a.qid,
      a.display,
      a.matchKey,
      String(a.sitelinks),
      String(a.priorShare),
      a.aliasKeys.join(' | '),
    ]),
    ...plan.aliases.map((a) => ['new alias', '', a.aliasKey, a.matchKey, '', '', '']),
    ...plan.sitelinks.map((s) => [
      'sitelinks',
      '',
      '',
      s.matchKey,
      String(s.sitelinks),
      String(s.priorShare),
      'if WIKIDATA without sitelinks',
    ]),
    ...plan.skipped.map((s) => ['skipped', s.qid, s.text, '', '', '', s.reason]),
    ...stale.map((k) => ['stale answer', '', '', k, '', '', 'no longer named by the query']),
  ];
  const header = ['action', 'qid', 'text', 'matchKey', 'sitelinks', 'prior', 'aliases / reason'];
  const rows = [header, ...lines];
  return `\uFEFF${rows.map((r) => r.map(cell).join(',')).join('\n')}\n`;
}

async function run(db: Db, argv: string[]): Promise<void> {
  const { values, positionals } = parseArgs({
    args: argv,
    allowPositionals: true,
    options: { 'dry-run': { type: 'string' }, prune: { type: 'boolean', default: false } },
  });
  const [slug, file] = positionals;
  if (!slug || !file || positionals.length !== 2) {
    console.error(USAGE);
    process.exitCode = 2;
    return;
  }
  const { promptId, letterRule, keys } = await promptKeys(db, slug);
  const entities = parseSparql(await query(readFileSync(file, 'utf8')));
  const plan = planImport(entities, keys, letterRule);
  const stale = staleAnswers(entities, await wikidataAnswers(db, promptId), letterRule);
  console.log(
    `${entities.length} items: ${plan.answers.length} new answers, ` +
      `${plan.answers.reduce((n, a) => n + a.aliasKeys.length, 0) + plan.aliases.length} new spellings, ` +
      `${plan.sitelinks.length} existing answers with sitelinks, ` +
      `${plan.skipped.length} skipped, ${stale.length} stale` +
      (values.prune || stale.length === 0 ? '' : ' (kept; --prune deletes them)'),
  );
  const out = values['dry-run'];
  if (out !== undefined) {
    writeFileSync(out, csv(plan, stale), 'utf8');
    console.log(`dry run: wrote ${out}; nothing was imported`);
    return;
  }
  await applyImport(db, promptId, plan);
  console.log(`imported into ${slug}`);
  if (!values.prune) return;
  const { removed, played } = await pruneAnswers(db, promptId, stale);
  console.log(`pruned ${removed.length} stale answers: ${removed.join('، ')}`);
  if (played.length > 0)
    console.log(`kept ${played.length} that players gave: ${played.join('، ')}`);
}

loadEnvFiles();
const db = createDb();
try {
  await run(db, process.argv.slice(2));
} catch (err) {
  console.error(err instanceof Error ? err.message : err);
  process.exitCode = 1;
} finally {
  await db.$disconnect();
}
