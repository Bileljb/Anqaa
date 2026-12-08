/**
 * Seeds the prompt bank from packages/content (V1.1). Idempotent: prompts are matched by slug,
 * answers by (prompt, matchKey), aliases by (prompt, aliasKey). Prompt status is never changed
 * here: new prompts start as DRAFT and are approved through the admin CLI (V1.2, §10.3).
 */
import { V0_PROMPTS } from '@anqa/content';
import { createDb } from '../src/db/client';
import { toSeedRows } from '../src/db/seed-data';
import { loadEnvFiles } from '../src/env';

loadEnvFiles();
const db = createDb();

try {
  for (const prompt of V0_PROMPTS) {
    const row = toSeedRows(prompt);
    const fields = {
      textAr: row.textAr,
      category: row.category,
      difficulty: row.difficulty,
      letterRule: row.letterRule,
      validitySource: row.validitySource,
    };
    await db.$transaction(async (tx) => {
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
    });
    console.log(`seeded ${row.slug}: ${row.answers.length} answers`);
  }
} finally {
  await db.$disconnect();
}
