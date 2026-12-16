import { describe, expect, it } from 'vitest';
import { assertNotMainDb, databaseId, seedTarget } from './guard';

const MAIN =
  'postgresql://u:p@ep-withered-morning-x.eu-central-1.aws.neon.tech/neondb?sslmode=verify-full';
const MAIN_POOLED =
  'postgresql://u:p@ep-withered-morning-x-pooler.eu-central-1.aws.neon.tech/neondb';
const DEV =
  'postgresql://u:p@ep-dev-branch-y.eu-central-1.aws.neon.tech/neondb?sslmode=verify-full';

describe('databaseId', () => {
  it('treats the pooled and direct Neon endpoints as one database', () => {
    expect(databaseId(MAIN_POOLED)).toBe(databaseId(MAIN));
  });

  it('tells databases apart by host, port and name', () => {
    expect(databaseId(DEV)).not.toBe(databaseId(MAIN));
    expect(databaseId('postgresql://localhost/anqa_dev')).not.toBe(
      databaseId('postgresql://localhost/anqa'),
    );
    expect(databaseId('postgresql://localhost/anqa')).toBe(
      databaseId('postgresql://localhost:5432/anqa'),
    );
  });
});

describe('assertNotMainDb', () => {
  const env = { DATABASE_URL: MAIN };

  it('refuses the main database, pooled or not', () => {
    expect(() => assertNotMainDb(MAIN, 'TEST_DATABASE_URL', env)).toThrow(/main database/);
    expect(() => assertNotMainDb(MAIN_POOLED, 'TEST_DATABASE_URL', env)).toThrow(/main database/);
  });

  it('refuses an unset URL and allows a separate branch', () => {
    expect(() => assertNotMainDb(undefined, 'DEV_DATABASE_URL', env)).toThrow(/not set/);
    expect(assertNotMainDb(DEV, 'DEV_DATABASE_URL', env)).toBe(DEV);
  });
});

describe('seedTarget', () => {
  it('seeds the dev branch by default', () => {
    expect(seedTarget([], { DATABASE_URL: MAIN, DEV_DATABASE_URL: DEV }).url).toBe(DEV);
  });

  it('refuses without a dev branch, or when it is the main database', () => {
    expect(() => seedTarget([], { DATABASE_URL: MAIN })).toThrow(/DEV_DATABASE_URL is not set/);
    expect(() => seedTarget([], { DATABASE_URL: MAIN, DEV_DATABASE_URL: MAIN })).toThrow(
      /main database/,
    );
  });

  it('seeds the main database only with --prod', () => {
    expect(seedTarget(['--prod'], { DATABASE_URL: MAIN, DEV_DATABASE_URL: DEV }).url).toBe(MAIN);
  });
});
