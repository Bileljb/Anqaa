import { describe, expect, it } from 'vitest';
import { checkConfig, loadConfig } from './config';

describe('RECEIPT_SECRET', () => {
  const strong = 'x'.repeat(32);

  it('is accepted when long enough', () => {
    const config = loadConfig({ RECEIPT_SECRET: strong });
    expect(checkConfig(config, { NODE_ENV: 'production' })).toEqual([]);
    expect(config.receiptSecret).toBe(strong);
  });

  it('falls back to a random secret with a warning outside production', () => {
    const config = loadConfig({});
    expect(checkConfig(config, {})).toHaveLength(1);
    expect(config.receiptSecret.length).toBeGreaterThanOrEqual(32);
  });

  it('refuses to start in production when unset or short', () => {
    expect(() => checkConfig(loadConfig({}), { NODE_ENV: 'production' })).toThrow(/RECEIPT_SECRET/);
    expect(() =>
      checkConfig(loadConfig({ RECEIPT_SECRET: 'short' }), { NODE_ENV: 'production' }),
    ).toThrow(/RECEIPT_SECRET/);
  });
});
