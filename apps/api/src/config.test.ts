import { describe, expect, it } from 'vitest';
import { checkConfig, loadConfig } from './config';

const strong = 'x'.repeat(32);
const prod = { NODE_ENV: 'production' };

describe('checkConfig', () => {
  it('accepts a full production config', () => {
    const config = loadConfig({ RECEIPT_SECRET: strong, REDIS_URL: 'rediss://example:6379' });
    expect(checkConfig(config, prod)).toEqual([]);
    expect(config.receiptSecret).toBe(strong);
  });

  it('falls back to a random secret and memory counters with warnings outside production', () => {
    const config = loadConfig({});
    const warnings = checkConfig(config, {});
    expect(warnings.join('\n')).toMatch(/RECEIPT_SECRET[\s\S]*REDIS_URL/);
    expect(config.receiptSecret.length).toBeGreaterThanOrEqual(32);
  });

  it('refuses to start in production without a strong RECEIPT_SECRET', () => {
    const redis = { REDIS_URL: 'rediss://example:6379' };
    expect(() => checkConfig(loadConfig(redis), prod)).toThrow(/RECEIPT_SECRET/);
    expect(() => checkConfig(loadConfig({ ...redis, RECEIPT_SECRET: 'short' }), prod)).toThrow(
      /RECEIPT_SECRET/,
    );
  });

  it('refuses to start in production without REDIS_URL', () => {
    expect(() => checkConfig(loadConfig({ RECEIPT_SECRET: strong }), prod)).toThrow(/REDIS_URL/);
  });
});
