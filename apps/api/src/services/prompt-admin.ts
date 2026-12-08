/** Prompt-bank rules for the admin CLI (PROJECT_SPEC §10.3). Pure: no database access. */
import type { SeedAnswer, SeedPrompt } from '@anqa/content';

/** A CLOSED_LIST prompt needs at least this many VALID answers before approval (§10.3 step 8). */
export const MIN_CLOSED_LIST = 30;

export interface ApprovalInput {
  status: string;
  validitySource: string | null;
  validAnswers: number;
}

/**
 * Reasons `prompt` cannot move to APPROVED; empty when it can. `allowShortList` (dev only)
 * waives the CLOSED_LIST minimum until V1.C content lands.
 */
export function approvalProblems(prompt: ApprovalInput, allowShortList = false): string[] {
  const problems: string[] = [];
  if (prompt.status !== 'DRAFT') problems.push(`status is ${prompt.status}, expected DRAFT`);
  if (prompt.validitySource === null) problems.push('validitySource is not set');
  if (
    prompt.validitySource === 'CLOSED_LIST' &&
    prompt.validAnswers < MIN_CLOSED_LIST &&
    !allowShortList
  )
    problems.push(
      `CLOSED_LIST has ${prompt.validAnswers} answers, ${MIN_CLOSED_LIST} needed (dev: --allow-short-list)`,
    );
  return problems;
}

/** Throws when a dev-only override flag is used in production. */
export function assertDevOnly(flag: string, env: NodeJS.ProcessEnv = process.env): void {
  if (env.NODE_ENV === 'production')
    throw new Error(`${flag} is not allowed with NODE_ENV=production`);
}

const VALIDITY_SOURCES = ['CLOSED_LIST', 'ENTITY', 'OPEN'] as const;
const SLUG = /^[a-z0-9]+(-[a-z0-9]+)*$/;

/**
 * Validates a prompt file for `admin prompts add`: one prompt object or an array of them, in
 * the packages/content `SeedPrompt` shape. Throws with every problem found.
 */
export function parseSeedPrompts(json: unknown): SeedPrompt[] {
  const items = Array.isArray(json) ? json : [json];
  const errors: string[] = [];
  const prompts = items.map((item, i) => {
    const at = (field: string) =>
      `#${i + 1}${typeof item?.slug === 'string' ? ` (${item.slug})` : ''}: ${field}`;
    if (typeof item !== 'object' || item === null) {
      errors.push(`#${i + 1}: not an object`);
      return null;
    }
    const o = item as Record<string, unknown>;
    if (typeof o.slug !== 'string' || !SLUG.test(o.slug))
      errors.push(at('slug must be kebab-case'));
    if (typeof o.textAr !== 'string' || o.textAr.trim() === '')
      errors.push(at('textAr is required'));
    if (typeof o.category !== 'string' || o.category.trim() === '')
      errors.push(at('category is required'));
    if (o.difficulty !== 1 && o.difficulty !== 2 && o.difficulty !== 3)
      errors.push(at('difficulty must be 1, 2 or 3'));
    if (!VALIDITY_SOURCES.includes(o.validitySource as (typeof VALIDITY_SOURCES)[number]))
      errors.push(at(`validitySource must be one of ${VALIDITY_SOURCES.join(', ')}`));
    if (
      o.letterRule !== undefined &&
      (typeof o.letterRule !== 'string' || o.letterRule.length === 0)
    )
      errors.push(at('letterRule must be a non-empty string'));
    if (!Array.isArray(o.answers)) errors.push(at('answers must be an array'));
    else
      o.answers.forEach((a: unknown, j: number) => {
        if (!isSeedAnswer(a))
          errors.push(
            at(`answers[${j}] needs display (string), prior (0..1), aliases? (string[])`),
          );
      });
    return o as unknown as SeedPrompt;
  });
  const slugs = prompts.map((p) => p?.slug);
  const dup = slugs.find((s, i) => s !== undefined && slugs.indexOf(s) !== i);
  if (dup !== undefined) errors.push(`duplicate slug ${dup}`);
  if (errors.length > 0) throw new Error(`invalid prompt file:\n  ${errors.join('\n  ')}`);
  return prompts as SeedPrompt[];
}

function isSeedAnswer(a: unknown): a is SeedAnswer {
  if (typeof a !== 'object' || a === null) return false;
  const o = a as Record<string, unknown>;
  return (
    typeof o.display === 'string' &&
    typeof o.prior === 'number' &&
    o.prior >= 0 &&
    o.prior <= 1 &&
    (o.aliases === undefined ||
      (Array.isArray(o.aliases) && o.aliases.every((x) => typeof x === 'string')))
  );
}
