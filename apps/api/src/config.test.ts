import { describe, expect, it } from 'vitest';
import { checkConfig, loadConfig } from './config';

describe('TRUST_UNSEEN_ANSWERS', () => {
  it('is off by default', () => {
    expect(loadConfig({}).trustUnseenAnswers).toBe(false);
    expect(checkConfig(loadConfig({}), {})).toEqual([]);
  });

  it('warns when turned on outside production', () => {
    const config = loadConfig({ TRUST_UNSEEN_ANSWERS: 'true' });
    expect(checkConfig(config, { NODE_ENV: 'development' })).toHaveLength(1);
  });

  it('refuses to start in production', () => {
    const config = loadConfig({ TRUST_UNSEEN_ANSWERS: 'true' });
    expect(() => checkConfig(config, { NODE_ENV: 'production' })).toThrow(/not allowed/);
  });
});
