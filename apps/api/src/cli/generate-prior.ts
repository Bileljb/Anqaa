/**
 * Cold-start priors (V1.4, PROJECT_SPEC §8.4) without an LLM (owner decision 2026-12-08):
 * export the priors to a CSV, edit them by hand, check, import. The LLM drafting step is added
 * when the LLM is enabled (before V2). Run with `pnpm --filter @anqa/api priors <command>`.
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { parseArgs } from 'node:util';
import { PromptStatus } from '../../generated/prisma/client';
import { createDb, type Db } from '../db/client';
import { loadPriorRows, savePriors } from '../db/priors';
import { TX_OPTIONS } from '../db/prompts';
import { rescaleSitelinkPriors } from '../db/sitelink-priors';
import { loadEnvFiles } from '../env';
import {
  checkPriors,
  hasProblems,
  normalizePriors,
  parseCsv,
  toCsv,
  type PriorRow,
} from '../services/priors';

const USAGE = `usage: priors <command>

  check [--status S]...            report answers without a prior and prompts whose priors sum above 1
  export <file.csv> [--status S]...
                                   write priors to a CSV (UTF-8) to edit by hand
  import <file.csv> [--normalize]  write the CSV's priors back; --normalize scales prompts that sum above 1
  scale [slug]... [--status S]...  re-derive Wikidata priors from sitelinks, scaled so each prompt's
                                   priors sum to at most 1 (overwrites hand edits of them), then check

  --status defaults to DRAFT, APPROVED and SCHEDULED.`;

function report(rows: readonly PriorRow[]): boolean {
  let ok = true;
  for (const rep of checkPriors(rows)) {
    const bad = hasProblems(rep);
    ok &&= !bad;
    const missing = rep.missing.length > 0 ? `  missing: ${rep.missing.join('، ')}` : '';
    console.log(
      `${bad ? 'FIX' : 'ok '}  ${rep.slug.padEnd(20)} ${String(rep.answers).padStart(4)} answers  sum ${rep.sum.toFixed(3)}${missing}`,
    );
  }
  return ok;
}

async function run(db: Db, argv: string[]): Promise<void> {
  const { values, positionals } = parseArgs({
    args: argv,
    allowPositionals: true,
    options: {
      status: { type: 'string', multiple: true },
      normalize: { type: 'boolean', default: false },
    },
  });
  const [command, file] = positionals;
  const statuses = (values.status ?? ['DRAFT', 'APPROVED', 'SCHEDULED']).map((s) =>
    s.toUpperCase(),
  );
  for (const s of statuses) if (!(s in PromptStatus)) throw new Error(`unknown status ${s}`);
  const load = () => loadPriorRows(db, statuses as PromptStatus[]);

  if (command === 'check' && file === undefined) {
    if (!report(await load())) process.exitCode = 1;
    return;
  }
  if (command === 'scale') {
    // Optional slugs after the command; otherwise every prompt in --status.
    const slugs = positionals.slice(1);
    const prompts = await db.prompt.findMany({
      where:
        slugs.length > 0 ? { slug: { in: slugs } } : { status: { in: statuses as PromptStatus[] } },
      select: { id: true, slug: true },
      orderBy: { slug: 'asc' },
    });
    for (const s of slugs)
      if (!prompts.some((p) => p.slug === s)) throw new Error(`unknown prompt ${s}`);
    for (const p of prompts) {
      const n = await db.$transaction((tx) => rescaleSitelinkPriors(tx, p.id), TX_OPTIONS);
      if (n > 0) console.log(`${p.slug}: ${n} Wikidata priors rescaled`);
    }
    if (!report(await load())) process.exitCode = 1;
    return;
  }
  if (command === 'export' && file !== undefined) {
    const rows = await load();
    writeFileSync(file, toCsv(rows), 'utf8');
    console.log(`wrote ${rows.length} answers to ${file}`);
    return;
  }
  if (command === 'import' && file !== undefined) {
    let rows = parseCsv(readFileSync(file, 'utf8'));
    if (values.normalize) rows = normalizePriors(rows);
    const over = checkPriors(rows).filter((r) => r.sum > 1 + 1e-9);
    if (over.length > 0)
      throw new Error(
        `priors sum above 1 for ${over.map((r) => r.slug).join(', ')}; fix them or pass --normalize`,
      );
    console.log(`updated ${await savePriors(db, rows)} priors`);
    report(rows);
    return;
  }
  console.error(USAGE);
  process.exitCode = 2;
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
