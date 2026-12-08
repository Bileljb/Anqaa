import { V0_PROMPTS } from '@anqa/content';
import { describe, expect, it } from 'vitest';
import { approvalProblems, assertDevOnly, MIN_CLOSED_LIST, parseSeedPrompts } from './prompt-admin';

const draft = {
  status: 'DRAFT',
  validitySource: 'CLOSED_LIST',
  validAnswers: MIN_CLOSED_LIST,
};

describe('approvalProblems (§10.3)', () => {
  it('accepts a full closed list', () => {
    expect(approvalProblems(draft)).toEqual([]);
  });

  it('blocks a short closed list unless overridden', () => {
    const short = { ...draft, validAnswers: MIN_CLOSED_LIST - 1 };
    expect(approvalProblems(short)).toHaveLength(1);
    expect(approvalProblems(short, true)).toEqual([]);
  });

  it('requires a validity source and DRAFT status; other sources have no list minimum', () => {
    expect(approvalProblems({ ...draft, validitySource: null })).toEqual([
      'validitySource is not set',
    ]);
    expect(approvalProblems({ ...draft, validitySource: 'ENTITY', validAnswers: 0 })).toEqual([]);
    expect(approvalProblems({ ...draft, validitySource: 'OPEN', validAnswers: 0 })).toEqual([]);
    expect(approvalProblems({ ...draft, status: 'SCHEDULED' })).toHaveLength(1);
  });
});

describe('assertDevOnly', () => {
  it('refuses overrides in production only', () => {
    expect(() => assertDevOnly('--x', { NODE_ENV: 'production' })).toThrow(/--x/);
    expect(() => assertDevOnly('--x', { NODE_ENV: 'development' })).not.toThrow();
    expect(() => assertDevOnly('--x', {})).not.toThrow();
  });
});

describe('parseSeedPrompts', () => {
  it('accepts the content package prompts, as an array or a single object', () => {
    const json = JSON.parse(JSON.stringify(V0_PROMPTS));
    expect(parseSeedPrompts(json)).toHaveLength(V0_PROMPTS.length);
    expect(parseSeedPrompts(json[0])).toHaveLength(1);
  });

  it('reports every problem', () => {
    const bad = {
      slug: 'Bad Slug',
      textAr: '',
      category: 'food',
      difficulty: 4,
      validitySource: 'LLM',
      answers: [{ display: 'شاي', prior: 2 }],
    };
    expect(() => parseSeedPrompts(bad)).toThrow(
      /slug[\s\S]*textAr[\s\S]*difficulty[\s\S]*validitySource[\s\S]*answers\[0\]/,
    );
  });

  it('rejects duplicate slugs', () => {
    const one = JSON.parse(JSON.stringify(V0_PROMPTS[0]));
    expect(() => parseSeedPrompts([one, one])).toThrow(/duplicate slug/);
  });
});
