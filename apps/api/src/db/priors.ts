/** Database side of `generate-prior.ts` (V1.4): read and write `CanonicalAnswer.priorShare`. */
import type { PromptStatus } from '../../generated/prisma/client';
import type { PriorRow } from '../services/priors';
import type { Db } from './client';
import { TX_OPTIONS } from './prompts';

/** Priors of past or retired prompts are history; changing them would rewrite old scores. */
const FROZEN: PromptStatus[] = ['USED', 'RETIRED'];

export async function loadPriorRows(db: Db, statuses: PromptStatus[]): Promise<PriorRow[]> {
  const prompts = await db.prompt.findMany({
    where: { status: { in: statuses } },
    orderBy: [{ createdAt: 'asc' }, { slug: 'asc' }],
    select: {
      slug: true,
      answers: {
        where: { validity: 'VALID' },
        orderBy: [{ priorShare: { sort: 'desc', nulls: 'last' } }, { matchKey: 'asc' }],
        select: { matchKey: true, display: true, priorShare: true },
      },
    },
  });
  return prompts.flatMap((p) =>
    p.answers.map((a) => ({
      slug: p.slug,
      matchKey: a.matchKey,
      display: a.display,
      priorShare: a.priorShare,
    })),
  );
}

/**
 * Writes priors back by (slug, matchKey). Throws, writing nothing, if a row names an unknown
 * prompt or answer, or a USED/RETIRED prompt. Rows without a prior are skipped.
 */
export async function savePriors(db: Db, rows: readonly PriorRow[]): Promise<number> {
  const slugs = [...new Set(rows.map((r) => r.slug))];
  const prompts = await db.prompt.findMany({
    where: { slug: { in: slugs } },
    select: {
      id: true,
      slug: true,
      status: true,
      answers: { select: { id: true, matchKey: true } },
    },
  });
  const bySlug = new Map(prompts.map((p) => [p.slug, p]));
  const errors: string[] = [];
  const updates: { id: string; priorShare: number }[] = [];
  for (const r of rows) {
    const p = bySlug.get(r.slug);
    if (!p) {
      errors.push(`unknown prompt ${r.slug}`);
      continue;
    }
    if (FROZEN.includes(p.status)) {
      errors.push(`${r.slug} is ${p.status}; its priors are frozen`);
      continue;
    }
    const answer = p.answers.find((a) => a.matchKey === r.matchKey);
    if (!answer) errors.push(`${r.slug}: unknown answer ${r.matchKey}`);
    else if (r.priorShare !== null) updates.push({ id: answer.id, priorShare: r.priorShare });
  }
  if (errors.length > 0) throw new Error([...new Set(errors)].join('\n'));
  await db.$transaction(async (tx) => {
    for (const u of updates)
      await tx.canonicalAnswer.update({ where: { id: u.id }, data: { priorShare: u.priorShare } });
  }, TX_OPTIONS);
  return updates.length;
}
