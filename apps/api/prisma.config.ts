import { existsSync } from 'node:fs';
import { defineConfig } from 'prisma/config';

// Same .env lookup as the API: apps/api/.env first, then the repo root.
for (const file of ['.env', '../../.env']) {
  if (existsSync(file)) {
    process.loadEnvFile(file);
    break;
  }
}

export default defineConfig({
  schema: 'prisma/schema.prisma',
  migrations: {
    path: 'prisma/migrations',
    seed: 'tsx prisma/seed.ts',
  },
  // Unset is fine for `prisma generate`; migrate and seed need it.
  datasource: { url: process.env['DATABASE_URL'] ?? '' },
});
