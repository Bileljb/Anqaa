/**
 * Seeds the prompt bank from packages/content (V1.1). Idempotent: prompts are matched by slug,
 * answers by (prompt, matchKey), aliases by (prompt, aliasKey). Prompt status is never changed
 * here: new prompts start as DRAFT and are approved through the admin CLI (V1.2, §10.3).
 *
 * Writes to the dev branch (`DEV_DATABASE_URL`) and refuses the main database; `--prod`
 * (`pnpm --filter @anqa/api db:seed:prod`) seeds the main `DATABASE_URL` on purpose.
 */
import { PROMPT_BANK } from '@anqa/content';
import { createDb } from '../src/db/client';
import { seedTarget } from '../src/db/guard';
import { TX_OPTIONS, upsertSeedPrompt } from '../src/db/prompts';
import { toSeedRows } from '../src/db/seed-data';
import { loadEnvFiles } from '../src/env';

loadEnvFiles();
const target = seedTarget(process.argv.slice(2));
const db = createDb(target.url);
console.log(`seeding the ${target.label}`);

try {
  for (const prompt of PROMPT_BANK) {
    const row = toSeedRows(prompt);
    await db.$transaction((tx) => upsertSeedPrompt(tx, row), TX_OPTIONS);
    console.log(`seeded ${row.slug}: ${row.answers.length} answers`);
  }
} finally {
  await db.$disconnect();
}
