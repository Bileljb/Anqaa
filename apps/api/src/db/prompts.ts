import type { Prisma } from '../../generated/prisma/client';
import type { SeedPromptRow } from './seed-data';
import { rescaleSitelinkPriors } from './sitelink-priors';

/**
 * Upserts one prompt with its answers and aliases, matched by slug, (prompt, matchKey) and
 * (prompt, aliasKey). Never changes `status`: new prompts start as DRAFT (§10.3).
 */
export async function upsertSeedPrompt(
  tx: Prisma.TransactionClient,
  row: SeedPromptRow,
): Promise<void> {
  const fields = {
    textAr: row.textAr,
    category: row.category,
    difficulty: row.difficulty,
    letterRule: row.letterRule,
    validitySource: row.validitySource,
  };
  const { id: promptId } = await tx.prompt.upsert({
    where: { slug: row.slug },
    create: { slug: row.slug, ...fields },
    update: fields,
  });
  for (const a of row.answers) {
    const { id: canonicalId } = await tx.canonicalAnswer.upsert({
      where: { promptId_matchKey: { promptId, matchKey: a.matchKey } },
      create: {
        promptId,
        display: a.display,
        matchKey: a.matchKey,
        source: 'SEED',
        priorShare: a.priorShare,
      },
      update: { display: a.display, priorShare: a.priorShare },
    });
    for (const aliasKey of a.aliasKeys) {
      await tx.answerAlias.upsert({
        where: { promptId_aliasKey: { promptId, aliasKey } },
        create: { promptId, aliasKey, canonicalId },
        update: { canonicalId },
      });
    }
  }
  // New seed priors change what is left for the prompt's Wikidata answers.
  await rescaleSitelinkPriors(tx, promptId);
}

/** Remote databases (Neon) need more than Prisma's 5 s default for a prompt's upserts. */
export const TX_OPTIONS = { timeout: 60_000, maxWait: 10_000 };
