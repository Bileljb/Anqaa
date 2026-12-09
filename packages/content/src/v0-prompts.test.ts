import { expect, it } from 'vitest';
import { V0_PROMPTS } from './v0-prompts';

it('has 7 prompts with distinct categories', () => {
  expect(V0_PROMPTS).toHaveLength(7);
  expect(new Set(V0_PROMPTS.map((p) => p.category)).size).toBe(7);
});
