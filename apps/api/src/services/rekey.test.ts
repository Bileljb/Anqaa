import { describe, expect, it } from 'vitest';
import { planRekey, type KeyRows } from './rekey';

const rows = (r: Partial<KeyRows>): KeyRows => ({ answers: [], aliases: [], rejected: [], ...r });

describe('planRekey', () => {
  it('leaves current keys alone', () => {
    const plan = planRekey(
      rows({
        answers: [{ id: 'a', promptId: 'p', key: 'قاهره' }],
        aliases: [{ id: 'x', promptId: 'p', key: 'cairo', canonicalId: 'a' }],
        rejected: [{ promptId: 'p', key: 'بيروط', verdict: 'INVALID', count: 2 }],
      }),
    );
    expect(plan).toEqual({
      answers: [],
      aliases: [],
      dropAliases: [],
      rejected: [],
      conflicts: [],
    });
  });

  it('rewrites stale answer and alias keys', () => {
    const plan = planRekey(
      rows({
        answers: [{ id: 'a', promptId: 'p', key: 'طاووس' }],
        aliases: [{ id: 'x', promptId: 'p', key: 'ريال سوسييداد', canonicalId: 'b' }],
      }),
    );
    expect(plan.answers).toEqual([{ id: 'a', from: 'طاووس', to: 'طاوس' }]);
    expect(plan.aliases).toEqual([{ id: 'x', from: 'ريال سوسييداد', to: 'ريال سوسيداد' }]);
  });

  it('drops an alias that folds onto its own answer or onto a sibling alias', () => {
    const plan = planRekey(
      rows({
        answers: [{ id: 'a', promptId: 'p', key: 'داوود' }],
        aliases: [
          { id: 'x', promptId: 'p', key: 'داود', canonicalId: 'a' },
          { id: 'y', promptId: 'p', key: 'طاوس', canonicalId: 'a' },
          { id: 'z', promptId: 'p', key: 'طاووس', canonicalId: 'a' },
        ],
      }),
    );
    expect(plan.answers).toEqual([{ id: 'a', from: 'داوود', to: 'داود' }]);
    expect(plan.dropAliases).toEqual([
      { id: 'x', key: 'داود' },
      { id: 'z', key: 'طاووس' },
    ]);
    expect(plan.aliases).toEqual([]);
  });

  it('skips keys that would join two different answers', () => {
    const plan = planRekey(
      rows({
        answers: [
          { id: 'a', promptId: 'p', key: 'طاووس' },
          { id: 'b', promptId: 'p', key: 'طاوس' },
          { id: 'c', promptId: 'q', key: 'طاووس' },
        ],
        aliases: [{ id: 'x', promptId: 'q', key: 'طاوووس', canonicalId: 'd' }],
      }),
    );
    // p: two answers meet. q: the answer moves, but an alias of another answer meets it.
    expect(plan.answers).toEqual([{ id: 'c', from: 'طاووس', to: 'طاوس' }]);
    expect(plan.conflicts).toHaveLength(2);
  });

  it('moves review rows to the folded key, merging counts', () => {
    const plan = planRekey(
      rows({
        rejected: [
          { promptId: 'p', key: 'فيينا', verdict: 'UNCERTAIN', count: 3 },
          { promptId: 'p', key: 'فييينا', verdict: 'UNCERTAIN', count: 2 },
          { promptId: 'p', key: 'كييف', verdict: 'UNCERTAIN', count: 1 },
        ],
      }),
    );
    expect(plan.rejected).toEqual([
      { promptId: 'p', from: 'فيينا', to: 'فينا', count: 3, merge: false },
      { promptId: 'p', from: 'فييينا', to: 'فينا', count: 2, merge: true },
      { promptId: 'p', from: 'كييف', to: 'كيف', count: 1, merge: false },
    ]);
  });
});
