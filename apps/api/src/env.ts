import { existsSync } from 'node:fs';

/** Loads apps/api/.env, or else the repo-root .env, into process.env (existing vars win). */
export function loadEnvFiles(): void {
  for (const file of ['.env', '../../.env']) {
    if (existsSync(file)) {
      process.loadEnvFile(file);
      return;
    }
  }
}
