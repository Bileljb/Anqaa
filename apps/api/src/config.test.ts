import { describe, expect, it } from 'vitest';
import { checkConfig, loadConfig } from './config';

const strong = 'x'.repeat(32);
const prod = { NODE_ENV: 'production' };
const full = { RECEIPT_SECRET: strong, REDIS_URL: 'rediss://example:6379', TURNSTILE_SECRET: 't' };

describe('checkConfig', () => {
  it('accepts a full production config', () => {
    const config = loadConfig(full);
    expect(checkConfig(config, prod)).toEqual([]);
    expect(config.receiptSecret).toBe(strong);
    expect(config.trustProxy).toBe('loopback');
  });

  it('falls back with warnings outside production', () => {
    const config = loadConfig({});
    const warnings = checkConfig(config, {});
    expect(warnings.join('\n')).toMatch(/RECEIPT_SECRET[\s\S]*REDIS_URL[\s\S]*TURNSTILE_SECRET/);
    expect(config.receiptSecret.length).toBeGreaterThanOrEqual(32);
  });

  it('refuses to start in production without a strong RECEIPT_SECRET', () => {
    const rest = { ...full, RECEIPT_SECRET: '' };
    expect(() => checkConfig(loadConfig(rest), prod)).toThrow(/RECEIPT_SECRET/);
    expect(() => checkConfig(loadConfig({ ...rest, RECEIPT_SECRET: 'short' }), prod)).toThrow(
      /RECEIPT_SECRET/,
    );
  });

  it('refuses to start in production without REDIS_URL', () => {
    expect(() => checkConfig(loadConfig({ ...full, REDIS_URL: '' }), prod)).toThrow(/REDIS_URL/);
  });

  it('refuses to start in production without TURNSTILE_SECRET', () => {
    expect(() => checkConfig(loadConfig({ ...full, TURNSTILE_SECRET: '' }), prod)).toThrow(
      /TURNSTILE_SECRET/,
    );
  });
});
