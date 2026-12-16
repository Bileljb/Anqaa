/**
 * Keeps dev scripts off the main database (owner decision 2026-12-16): `DATABASE_URL` is the main
 * database the app and admin CLI use; the seed writes to `DEV_DATABASE_URL` (a Neon dev branch)
 * and the DB tests to `TEST_DATABASE_URL`. Seeding the main database takes an explicit `--prod`.
 */

/** Which database a URL names: host (Neon's `-pooler` endpoint folded in), port and name. */
export function databaseId(url: string): string {
  const u = new URL(url);
  const host = u.hostname.toLowerCase().replace(/^([^.]+)-pooler\./, '$1.');
  return `${host}:${u.port || '5432'}${u.pathname}`;
}

/** Throws unless `url` is set and names a different database than the main `DATABASE_URL`. */
export function assertNotMainDb(
  url: string | undefined,
  name: string,
  env: NodeJS.ProcessEnv = process.env,
): string {
  if (!url) throw new Error(`${name} is not set (see .env.example)`);
  const main = env['DATABASE_URL'];
  if (main && databaseId(url) === databaseId(main))
    throw new Error(
      `${name} points at the main database (DATABASE_URL); use a separate Neon branch`,
    );
  return url;
}

/**
 * The database the seed writes to: `DEV_DATABASE_URL`, never the main database, unless `--prod`
 * is passed, which seeds `DATABASE_URL` on purpose.
 */
export function seedTarget(argv: readonly string[], env: NodeJS.ProcessEnv = process.env) {
  if (argv.includes('--prod')) {
    const url = env['DATABASE_URL'];
    if (!url) throw new Error('DATABASE_URL is not set (see .env.example)');
    return { url, label: 'main database (--prod)' };
  }
  return {
    url: assertNotMainDb(env['DEV_DATABASE_URL'], 'DEV_DATABASE_URL', env),
    label: 'dev database',
  };
}
