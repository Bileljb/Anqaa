/**
 * Keeps a prompt's sitelink-derived priors (§8.4) scaled to fit: run after anything that adds,
 * removes or reprices its answers (Wikidata import or prune, seed, review accept).
 */
import { priorFromSitelinks } from '@anqa/shared';
import type { Prisma } from '../../generated/prisma/client';
import { scaleSitelinkPriors } from '../services/priors';

/** Priors of past or retired prompts are history; changing them would rewrite old scores. */
const FROZEN = new Set(['USED', 'RETIRED']);

/**
 * Re-derives the prompt's WIKIDATA priors from their sitelinks, scaled so all its VALID priors
 * sum to at most 1. A WIKIDATA answer with sitelinks always gets the derived prior (a hand edit
 * of one is overwritten); everything else counts as fixed. Returns how many priors changed.
 */
export async function rescaleSitelinkPriors(
  tx: Prisma.TransactionClient,
  promptId: string,
): Promise<number> {
  const prompt = await tx.prompt.findUniqueOrThrow({
    where: { id: promptId },
    select: {
      status: true,
      answers: {
        where: { validity: 'VALID' },
        select: { id: true, source: true, sitelinks: true, priorShare: true },
      },
    },
  });
  if (FROZEN.has(prompt.status)) return 0;
  const derived = prompt.answers.filter((a) => a.source === 'WIKIDATA' && a.sitelinks !== null);
  const fixed = prompt.answers
    .filter((a) => !derived.includes(a))
    .reduce((s, a) => s + (a.priorShare ?? 0), 0);
  const scaled = scaleSitelinkPriors(
    derived.map((a) => priorFromSitelinks(a.sitelinks!)),
    fixed,
  );
  const changed = derived
    .map((a, i) => ({ id: a.id, prior: scaled[i]!, old: a.priorShare }))
    .filter((c) => c.prior !== c.old);
  if (changed.length > 0)
    // One statement for the whole list (arab-city has 250 Wikidata answers).
    await tx.$executeRaw`
      UPDATE "CanonicalAnswer" AS a SET "priorShare" = t.prior
      FROM unnest(${changed.map((c) => c.id)}::text[], ${changed.map((c) => c.prior)}::float8[])
        AS t(id, prior)
      WHERE a."id" = t.id`;
  return changed.length;
}
