/**
 * Brings stored match keys up to today's normalization (`foldKey`, §8.1). The game folds keys
 * as it loads a day, but the seed, Wikidata import and review commands look rows up by the key
 * they compute now, so stale rows would get duplicates beside them. Pure planning; `admin
 * rekey` applies the plan.
 */
import { foldKey } from '@anqa/shared';

export interface KeyRows {
  answers: { id: string; promptId: string; key: string }[];
  /** `promptId` null: a global alias. */
  aliases: { id: string; promptId: string | null; key: string; canonicalId: string }[];
  rejected: { promptId: string; key: string; verdict: string; count: number }[];
}

export interface Rekey {
  id: string;
  from: string;
  to: string;
}

export interface RekeyPlan {
  answers: Rekey[];
  aliases: Rekey[];
  /** Aliases whose folded key already names the same answer. */
  dropAliases: { id: string; key: string }[];
  /** Queue rows moved to the folded key; `merge` adds the count to a row already there. */
  rejected: { promptId: string; from: string; to: string; count: number; merge: boolean }[];
  /** Rows left untouched because folding would make two different things share a key. */
  conflicts: string[];
}

function groupBy<T>(rows: readonly T[], keyOf: (row: T) => string): Map<string, T[]> {
  const groups = new Map<string, T[]>();
  for (const row of rows) {
    const k = keyOf(row);
    groups.set(k, [...(groups.get(k) ?? []), row]);
  }
  return groups;
}

const isStale = (key: string) => foldKey(key) !== key;

export function planRekey(rows: KeyRows): RekeyPlan {
  const plan: RekeyPlan = {
    answers: [],
    aliases: [],
    dropAliases: [],
    rejected: [],
    conflicts: [],
  };

  // Answers: (promptId, folded key) → the answers that would share it.
  const answerOwner = new Map<string, string>();
  const movedAnswers = new Set<string>();
  for (const [scope, group] of groupBy(rows.answers, (a) => `${a.promptId}\n${foldKey(a.key)}`)) {
    const to = foldKey(group[0]!.key);
    if (group.length > 1) {
      if (group.some((a) => isStale(a.key)))
        plan.conflicts.push(`answers ${group.map((a) => a.key).join(' / ')} would all be ${to}`);
      continue;
    }
    const a = group[0]!;
    answerOwner.set(scope, a.id);
    if (isStale(a.key)) {
      plan.answers.push({ id: a.id, from: a.key, to });
      movedAnswers.add(scope);
    }
  }

  const aliasScope = (a: KeyRows['aliases'][number]) => `${a.promptId ?? ''}\n${foldKey(a.key)}`;
  for (const [scope, group] of groupBy(rows.aliases, aliasScope)) {
    if (!group.some((a) => isStale(a.key)) && !movedAnswers.has(scope)) continue;
    const to = foldKey(group[0]!.key);
    const answer = answerOwner.get(scope);
    if (answer !== undefined) {
      // The answer itself now has this key: same answer → the alias is redundant.
      if (group.every((a) => a.canonicalId === answer))
        for (const a of group) plan.dropAliases.push({ id: a.id, key: a.key });
      else
        plan.conflicts.push(`alias ${group.map((a) => a.key).join(' / ')} would be answer ${to}`);
      continue;
    }
    if (new Set(group.map((a) => a.canonicalId)).size > 1) {
      plan.conflicts.push(`aliases ${group.map((a) => a.key).join(' / ')} of different answers`);
      continue;
    }
    const keep = group.find((a) => !isStale(a.key)) ?? group[0]!;
    if (isStale(keep.key)) plan.aliases.push({ id: keep.id, from: keep.key, to });
    for (const a of group) if (a !== keep) plan.dropAliases.push({ id: a.id, key: a.key });
  }

  for (const group of groupBy(rows.rejected, (r) => `${r.promptId}\n${foldKey(r.key)}`).values()) {
    if (!group.some((r) => isStale(r.key))) continue;
    const to = foldKey(group[0]!.key);
    if (new Set(group.map((r) => r.verdict)).size > 1) {
      plan.conflicts.push(`review rows ${group.map((r) => r.key).join(' / ')} disagree`);
      continue;
    }
    // The first row moved becomes the target when none has the folded key yet.
    let target = group.some((r) => r.key === to);
    for (const r of group.filter((g) => isStale(g.key))) {
      plan.rejected.push({ promptId: r.promptId, from: r.key, to, count: r.count, merge: target });
      target = true;
    }
  }
  return plan;
}
