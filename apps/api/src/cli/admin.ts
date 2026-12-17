/**
 * Admin CLI (V1.2, PROJECT_SPEC §7 "Admin: V1 CLI scripts", §10.3).
 * Run with `pnpm --filter @anqa/api admin <command>`; see USAGE.
 */
import { readFileSync } from 'node:fs';
import { parseArgs } from 'node:util';
import { ADMIN_ACCEPT_PRIOR, dayKey } from '@anqa/shared';
import { PromptStatus } from '../../generated/prisma/client';
import { loadConfig } from '../config';
import {
  addPrompts,
  approvePrompt,
  clearDay,
  feedbackSummary,
  listSuggestions,
  markSuggestions,
  listPrompts,
  recyclePrompts,
  rekeyStoredKeys,
  retirePrompt,
  reviewAccept,
  reviewAlias,
  reviewList,
  reviewReject,
  scheduleDays,
  showSchedule,
} from '../db/admin';
import { createDb, type Db } from '../db/client';
import { loadEnvFiles } from '../env';
import { assertDevOnly, parseSeedPrompts } from '../services/prompt-admin';
import { LOOKAHEAD_DAYS } from '../services/schedule';

const USAGE = `usage: admin <command>

  prompts list [--status DRAFT|APPROVED|SCHEDULED|USED|RETIRED]
  prompts add <file.json>          add/update DRAFT prompts (SeedPrompt shape, object or array)
  prompts approve <slug>... [--allow-short-list]
                                   DRAFT -> APPROVED (§10.3 gate; the flag is dev only)
  prompts retire <slug>...         -> RETIRED (not while SCHEDULED)
  prompts recycle                  dev only: USED -> APPROVED, to reschedule the small V0 bank
  schedule [--days ${LOOKAHEAD_DAYS}] [--allow-partial]
                                   fill the next days from APPROVED prompts (the flag is dev only)
  schedule show                    list today's and future sets
  schedule clear <YYYY-MM-DD>      delete a future set; its prompts go back to APPROVED

  review list [--prompt slug] [--min N] [--limit N] [--invalid]
                                   unknown answers by count (--invalid: the ones marked INVALID)
  review accept <slug> <answer> [--display text] [--prior ${ADMIN_ACCEPT_PRIOR}]
                                   make it a VALID answer (source ADMIN) with that prior share
  review alias <slug> <answer> <existing answer>
                                   make it another spelling of an existing answer
  review reject <slug> <answer>    mark it INVALID: players see «غير صالح»

  feedback [--days 14]             ratings (1–5) per day
  suggestions list [--status new] [--limit 50]
                                   players' prompt ideas, oldest first
  suggestions mark <done|rejected> <id>...

  rekey [--apply]                  list stored keys that today's normalization changes
                                   (repeated ي/و); --apply rewrites them. Run before seeding
                                   or importing after a normalization change.

  Live players see review changes within 60 s.`;

const DATE = /^\d{4}-\d{2}-\d{2}$/;

async function run(db: Db, argv: string[]): Promise<void> {
  const { values, positionals } = parseArgs({
    args: argv,
    allowPositionals: true,
    options: {
      status: { type: 'string' },
      days: { type: 'string' },
      'allow-short-list': { type: 'boolean', default: false },
      'allow-partial': { type: 'boolean', default: false },
      prompt: { type: 'string' },
      min: { type: 'string' },
      limit: { type: 'string' },
      invalid: { type: 'boolean', default: false },
      display: { type: 'string' },
      prior: { type: 'string' },
      apply: { type: 'boolean', default: false },
    },
  });
  const [group, command, ...args] = positionals;
  const config = loadConfig();
  const today = dayKey(new Date(), config.dayTz);

  if (group === 'prompts' && command === 'list') {
    const status = values.status?.toUpperCase();
    if (status !== undefined && !(status in PromptStatus))
      throw new Error(`unknown status ${status}`);
    const rows = await listPrompts(db, status as PromptStatus | undefined);
    for (const p of rows)
      console.log(
        [
          p.status.padEnd(9),
          `d${p.difficulty}`,
          (p.validitySource ?? '-').padEnd(11),
          String(p.answers).padStart(4),
          p.category.padEnd(10),
          p.slug,
          p.textAr,
        ].join('  '),
      );
    console.log(`${rows.length} prompts`);
    return;
  }
  if (group === 'prompts' && command === 'add' && args.length === 1) {
    const prompts = parseSeedPrompts(JSON.parse(readFileSync(args[0]!, 'utf8')));
    for (const line of await addPrompts(db, prompts)) console.log(`added ${line}`);
    return;
  }
  if (group === 'prompts' && command === 'approve' && args.length > 0) {
    if (values['allow-short-list']) assertDevOnly('--allow-short-list');
    for (const slug of args) {
      await approvePrompt(db, slug, values['allow-short-list']);
      console.log(`approved ${slug}`);
    }
    return;
  }
  if (group === 'prompts' && command === 'retire' && args.length > 0) {
    for (const slug of args) {
      await retirePrompt(db, slug);
      console.log(`retired ${slug}`);
    }
    return;
  }
  if (group === 'prompts' && command === 'recycle' && args.length === 0) {
    assertDevOnly('prompts recycle');
    console.log(`recycled ${await recyclePrompts(db, today)} USED prompts to APPROVED`);
    return;
  }
  if (group === 'schedule' && command === undefined) {
    if (values['allow-partial']) assertDevOnly('--allow-partial');
    const days = values.days === undefined ? LOOKAHEAD_DAYS : Number(values.days);
    if (!Number.isInteger(days) || days < 1 || days > 366) throw new Error('--days must be 1..366');
    const result = await scheduleDays(db, {
      today,
      days,
      epochDay: config.epochDay,
      allowPartial: values['allow-partial'],
    });
    if (result.markedUsed > 0) console.log(`marked ${result.markedUsed} past prompts USED`);
    for (const day of result.created)
      console.log(`scheduled ${day.date}: ${day.prompts.map((p) => p.slug).join(', ')}`);
    const covered = result.existing.length + result.created.length;
    console.log(`${covered} of ${days} days from ${today} have a set`);
    if (result.unfilled.length > 0) {
      console.error(
        `WARNING (--allow-partial): unfilled ${result.unfilled.join(', ')}: ${result.reason}`,
      );
      process.exitCode = 1;
    }
    return;
  }
  if (group === 'schedule' && command === 'show') {
    const sets = await showSchedule(db, today);
    for (const s of sets) {
      console.log(`${s.date}  #${s.dayNumber}`);
      for (const p of s.prompts)
        console.log(`  ${p.position}. d${p.difficulty}  ${p.category.padEnd(10)}  ${p.slug}`);
    }
    if (sets.length === 0) console.log(`no sets from ${today} on`);
    return;
  }
  if (group === 'schedule' && command === 'clear' && args.length === 1 && DATE.test(args[0]!)) {
    const slugs = await clearDay(db, args[0]!, today);
    console.log(`cleared ${args[0]}; back to APPROVED: ${slugs.join(', ')}`);
    return;
  }
  if (group === 'review' && command === 'list' && args.length === 0) {
    const min = values.min === undefined ? 1 : Number(values.min);
    const limit = values.limit === undefined ? 50 : Number(values.limit);
    if (!Number.isInteger(min) || !Number.isInteger(limit) || min < 1 || limit < 1)
      throw new Error('--min and --limit must be positive integers');
    const rows = await reviewList(db, {
      slug: values.prompt,
      min,
      limit,
      verdict: values.invalid ? 'INVALID' : 'UNCERTAIN',
    });
    for (const r of rows)
      console.log(`${String(r.count).padStart(5)}  ${r.slug.padEnd(20)} ${r.key}`);
    console.log(`${rows.length} keys`);
    return;
  }
  if (group === 'review' && command === 'accept' && args.length === 2) {
    const prior = values.prior === undefined ? undefined : Number(values.prior);
    const key = await reviewAccept(db, args[0]!, args[1]!, values.display, prior);
    console.log(`accepted "${key}" for ${args[0]}`);
    return;
  }
  if (group === 'review' && command === 'alias' && args.length === 3) {
    const display = await reviewAlias(db, args[0]!, args[1]!, args[2]!);
    console.log(`"${args[1]}" now counts as «${display}» for ${args[0]}`);
    return;
  }
  if (group === 'review' && command === 'reject' && args.length === 2) {
    const key = await reviewReject(db, args[0]!, args[1]!);
    console.log(`marked "${key}" INVALID for ${args[0]}`);
    return;
  }
  if (group === 'feedback' && command === undefined) {
    const days = values.days === undefined ? 14 : Number(values.days);
    if (!Number.isInteger(days) || days < 1) throw new Error('--days must be a positive integer');
    for (const d of await feedbackSummary(db, days))
      console.log(
        `${d.date}  #${String(d.dayNumber).padEnd(4)}  ${String(d.ratings).padStart(5)} ratings  ${d.average === null ? '-' : d.average.toFixed(2)}`,
      );
    return;
  }
  if (group === 'suggestions' && command === 'list') {
    const limit = values.limit === undefined ? 50 : Number(values.limit);
    if (!Number.isInteger(limit) || limit < 1)
      throw new Error('--limit must be a positive integer');
    const rows = await listSuggestions(db, values.status ?? 'new', limit);
    for (const s of rows)
      console.log(`${s.id}  ${s.createdAt.toISOString().slice(0, 10)}  ${s.text}`);
    console.log(`${rows.length} suggestions`);
    return;
  }
  if (group === 'suggestions' && command === 'mark' && args.length >= 2) {
    const [status, ...ids] = args;
    if (status !== 'done' && status !== 'rejected')
      throw new Error('status must be done or rejected');
    console.log(`marked ${await markSuggestions(db, ids, status)} suggestions ${status}`);
    return;
  }
  if (group === 'rekey' && command === undefined) {
    const apply = values.apply;
    const plan = await rekeyStoredKeys(db, apply);
    for (const a of plan.answers) console.log(`answer  ${a.from} -> ${a.to}`);
    for (const a of plan.aliases) console.log(`alias   ${a.from} -> ${a.to}`);
    for (const a of plan.dropAliases) console.log(`drop    alias ${a.key} (same answer)`);
    for (const r of plan.rejected)
      console.log(`review  ${r.from} -> ${r.to}${r.merge ? ` (merged, +${r.count})` : ''}`);
    for (const c of plan.conflicts) console.log(`skip    ${c}`);
    const n = plan.answers.length + plan.aliases.length + plan.dropAliases.length;
    const changes = n + plan.rejected.length;
    console.log(apply ? `rewrote ${changes} rows` : `${changes} rows to change; --apply to write`);
    return;
  }
  console.error(USAGE);
  process.exitCode = 2;
}

loadEnvFiles();
const db = createDb();
try {
  await run(db, process.argv.slice(2));
} catch (err) {
  console.error(err instanceof Error ? err.message : err);
  process.exitCode = 1;
} finally {
  await db.$disconnect();
}
