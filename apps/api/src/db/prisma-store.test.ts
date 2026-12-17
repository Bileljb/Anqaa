/**
 * PrismaStore against a real Postgres (the Neon `test` branch). Runs only when TEST_DATABASE_URL
 * is set (see README); CI skips it. Each run creates its own prompts and a set on a far-future
 * date, and deletes them afterwards.
 */
import { randomUUID } from 'node:crypto';
import { V0_PROMPTS } from '@anqa/content';
import { ADMIN_ACCEPT_PRIOR } from '@anqa/shared';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { checkConfig, loadConfig } from '../config';
import { loadEnvFiles } from '../env';
import { MemoryCounters } from '../services/counters';
import { GameError, GameService } from '../services/game';
import { checkPriors } from '../services/priors';
import { RejectLog } from '../services/reject-log';
import { planImport } from '../services/wikidata';
import {
  applyImport,
  promptKeys,
  pruneAnswers,
  reviewAccept,
  reviewAlias,
  reviewList,
  reviewReject,
} from './admin';
import { createDb, type Db } from './client';
import { assertNotMainDb } from './guard';
import { loadPriorRows } from './priors';
import { PrismaStore } from './prisma-store';
import { TX_OPTIONS, upsertSeedPrompt } from './prompts';
import { toSeedRows } from './seed-data';
import { rescaleSitelinkPriors } from './sitelink-priors';

loadEnvFiles();
// Never the main database: the tests write (and delete) rows.
const url = process.env['TEST_DATABASE_URL']
  ? assertNotMainDb(process.env['TEST_DATABASE_URL'], 'TEST_DATABASE_URL')
  : undefined;
/** Fixture setup is ~50 round trips, plus a Neon cold start. */
const HOOK_TIMEOUT_MS = 120_000;

describe.skipIf(!url)('PrismaStore (TEST_DATABASE_URL)', { timeout: 60_000 }, () => {
  const tag = randomUUID().slice(0, 8);
  // A random far-future day; beforeAll checks it is free.
  const day = parseInt(tag, 16);
  const date = `${2100 + (day % 100)}-${String(1 + (day % 12)).padStart(2, '0')}-${String(1 + (day % 28)).padStart(2, '0')}`;
  const config = loadConfig({});
  checkConfig(config, {});
  let db: Db;
  let now = Date.parse(`${date}T12:00:00Z`);
  let game: GameService;
  let store: PrismaStore;
  const counters = new MemoryCounters();
  let rejects: RejectLog;
  let dailySetId = '';
  const promptIds: string[] = [];
  const player = (n: number) => `it-${tag}-player-${n}`;

  beforeAll(async () => {
    db = createDb(url);
    if (await db.dailySet.findUnique({ where: { date } }))
      throw new Error(`${date} is taken; rerun`);
    // Seven small prompts (3 answers each) keep the fixture quick over the network.
    for (const p of V0_PROMPTS) {
      const row = toSeedRows({ ...p, slug: `it-${tag}-${p.slug}`, answers: p.answers.slice(0, 3) });
      await db.$transaction((tx) => upsertSeedPrompt(tx, row), TX_OPTIONS);
      promptIds.push((await db.prompt.findUniqueOrThrow({ where: { slug: row.slug } })).id);
    }
    const set = await db.dailySet.create({
      data: {
        date,
        dayNumber: 1_000_000 + parseInt(tag.slice(0, 6), 16),
        prompts: { create: promptIds.map((promptId, i) => ({ position: i + 1, promptId })) },
      },
    });
    dailySetId = set.id;
    store = new PrismaStore(db);
    rejects = new RejectLog(store);
    game = new GameService(config, { store, counters, rejects }, () => now);
  }, HOOK_TIMEOUT_MS);

  afterAll(async () => {
    if (!db) return;
    const runs = await db.run.findMany({ where: { dailySetId }, select: { id: true } });
    const runIds = runs.map((r) => r.id);
    await db.runAnswer.deleteMany({ where: { runId: { in: runIds } } });
    await db.run.deleteMany({ where: { id: { in: runIds } } });
    await db.player.deleteMany({ where: { id: { startsWith: `it-${tag}-` } } });
    await db.answerCount.deleteMany({ where: { dailySetId } });
    await db.rejectedAnswer.deleteMany({ where: { promptId: { in: promptIds } } });
    await db.dailySetPrompt.deleteMany({ where: { dailySetId } });
    await db.dailySet.deleteMany({ where: { id: dailySetId } });
    await db.answerAlias.deleteMany({ where: { canonical: { promptId: { in: promptIds } } } });
    await db.canonicalAnswer.deleteMany({ where: { promptId: { in: promptIds } } });
    await db.prompt.deleteMany({ where: { id: { in: promptIds } } });
    await db.$disconnect();
  }, HOOK_TIMEOUT_MS);

  async function playAll(p: string) {
    const { runId } = await game.startRun(p);
    for (let n = 1; n <= 7; n++) {
      await game.showPrompt(runId, p, n);
      now += 1000;
      const r = await game.answer(runId, p, { n, input: V0_PROMPTS[n - 1]!.answers[0]!.display });
      expect(r.status).toBe('accepted');
    }
    return game.finish(runId, p);
  }

  it('loads the scheduled set', async () => {
    const t = await game.today();
    expect(t.date).toBe(date);
    expect(t.prompts).toHaveLength(7);
  });

  it('keeps one run per player, even when starts race', async () => {
    const ids = await Promise.all([1, 2, 3].map(() => game.startRun(player(0))));
    expect(new Set(ids.map((r) => r.runId)).size).toBe(1);
  });

  it('plays two runs concurrently and counts both', async () => {
    const [a, b] = await Promise.all([playAll(player(1)), playAll(player(2))]);
    expect(a.score).toBeGreaterThan(0);
    expect(b.sample).toBeGreaterThanOrEqual(1);
    expect((await counters.counts(dailySetId, 1)).total).toBe(2);
    const again = await game.finish((await game.startRun(player(1))).runId, player(1));
    expect(again.score).toBe(a.score);
    expect(again.sample).toBe(2);
  });

  it('accepts exactly one of several racing answers for the same prompt', async () => {
    const p = player(3);
    const { runId } = await game.startRun(p);
    await game.showPrompt(runId, p, 1);
    now += 1000;
    const results = await Promise.allSettled(
      ['القاهرة', 'دبي', 'الرياض'].map((input) => game.answer(runId, p, { n: 1, input })),
    );
    expect(results.filter((r) => r.status === 'fulfilled')).toHaveLength(1);
    for (const r of results.filter((r) => r.status === 'rejected'))
      expect((r as PromiseRejectedResult).reason).toBeInstanceOf(GameError);
  });

  it('rejects an answer replayed after the deadline', async () => {
    const p = player(4);
    const { runId } = await game.startRun(p);
    await game.showPrompt(runId, p, 1);
    now += 33_001;
    expect(await game.answer(runId, p, { n: 1, input: 'القاهرة' })).toEqual({ status: 'timeout' });
    await expect(game.answer(runId, p, { n: 1, input: 'القاهرة' })).rejects.toMatchObject({
      status: 409,
    });
    const row = await db.runAnswer.findUniqueOrThrow({
      where: { runId_position: { runId, position: 1 } },
    });
    expect(row).toMatchObject({ tier: 'timeout', points: 0, canonicalId: null });
  });

  it('stores durable counts and scores for the Redis counters, never lowering a count', async () => {
    const [a, b] = ['cid-a', 'cid-b'];
    await store.saveCounts(
      dailySetId,
      7,
      new Map([
        [a, 5],
        [b, 2],
      ]),
    );
    // A stale writer (lower value for a) must not win; b grows.
    await store.saveCounts(
      dailySetId,
      7,
      new Map([
        [a, 3],
        [b, 4],
      ]),
    );
    expect(await store.loadCounts(dailySetId, 7)).toEqual(
      new Map([
        [a, 5],
        [b, 4],
      ]),
    );
    const scores = await store.loadScores(dailySetId);
    expect(scores.size).toBeGreaterThanOrEqual(2);
    for (const s of scores.values()) expect(s).toBeGreaterThan(0);
  });

  it('feeds the review queue and applies admin verdicts to live play (§8.3.1)', async () => {
    const slug = `it-${tag}-arab-city`;
    const p = player(5);
    const { runId } = await game.startRun(p);
    await game.showPrompt(runId, p, 1);
    now += 1000;
    for (const input of ['شفشاون', 'شفشاون', 'افران', 'xyzzyq'])
      expect(await game.answer(runId, p, { n: 1, input })).toMatchObject({
        reason: 'unknown_answer',
      });
    await rejects.flush();
    const queue = await reviewList(db, { slug, min: 1, limit: 10 });
    expect(queue.map((r) => [r.key, r.count, r.source])).toEqual([
      ['شفشاون', 2, 'SYSTEM'],
      ['افران', 1, 'SYSTEM'],
      ['xyzzyq', 1, 'SYSTEM'],
    ]);

    await reviewAccept(db, slug, 'شفشاون', 'شفشاون');
    await reviewAlias(db, slug, 'cairo city', 'القاهرة');
    await reviewReject(db, slug, 'xyzzyq');
    await expect(reviewAccept(db, slug, 'القاهرة')).rejects.toThrow(/already/);
    const accepted = await db.canonicalAnswer.findFirstOrThrow({
      where: { prompt: { slug }, matchKey: 'شفشاون' },
    });
    expect(accepted.priorShare).toBe(ADMIN_ACCEPT_PRIOR);
    expect((await reviewList(db, { slug, min: 1, limit: 10 })).map((r) => r.key)).toEqual([
      'افران',
    ]);

    // The day cache expires after 60 s; new players then see the admin's verdicts.
    now += 61_000;
    const expected = [
      ['xyzzyq', { status: 'invalid', reason: 'invalid_answer' }],
      ['شفشاون', { status: 'accepted', display: 'شفشاون' }],
      ['cairo city', { status: 'accepted', display: 'القاهرة' }],
    ] as const;
    for (const [i, [input, outcome]] of expected.entries()) {
      const q = player(6 + i);
      const run = await game.startRun(q);
      await game.showPrompt(run.runId, q, 1);
      now += 1000;
      expect(await game.answer(run.runId, q, { n: 1, input })).toMatchObject(outcome);
    }
  });

  it('prices Wikidata imports by sitelinks and backfills older imports (§8.4)', async () => {
    // An import from before sitelinks were stored: no sitelinks, no prior.
    const { promptId } = await promptKeys(db, `it-${tag}-arab-city`);
    await db.canonicalAnswer.create({
      data: { promptId, display: 'دير مواس', matchKey: 'دير مواس', source: 'WIKIDATA' },
    });
    const { keys } = await promptKeys(db, `it-${tag}-arab-city`);
    await applyImport(
      db,
      promptId,
      planImport(
        [
          { qid: 'Q1', labelAr: 'دير مواس', sitelinks: 3, spellings: [] },
          { qid: 'Q2', labelAr: 'طنجة المتوسط', sitelinks: 70, spellings: [] },
        ],
        keys,
        null,
      ),
    );
    const rows = await db.canonicalAnswer.findMany({
      where: { promptId, source: 'WIKIDATA' },
      orderBy: { display: 'asc' },
      select: { display: true, sitelinks: true, priorShare: true },
    });
    expect(rows).toEqual([
      { display: 'دير مواس', sitelinks: 3, priorShare: 0.0002 },
      { display: 'طنجة المتوسط', sitelinks: 70, priorShare: 0.01 },
    ]);
  });

  it('prunes stale Wikidata answers with their spellings, but keeps one a player gave', async () => {
    const { promptId } = await promptKeys(db, `it-${tag}-arab-city`);
    const stale = await db.canonicalAnswer.create({
      data: {
        promptId,
        display: 'الشيخ عثمان',
        matchKey: 'شيخ عثمان',
        source: 'WIKIDATA',
        aliases: { create: { promptId, aliasKey: 'sheikh othman' } },
      },
    });
    const played = await db.canonicalAnswer.create({
      data: {
        promptId,
        display: 'المعلا',
        matchKey: 'معلا',
        source: 'WIKIDATA',
        sitelinks: 3,
        priorShare: 0.0002,
      },
    });
    await db.answerCount.create({
      data: { dailySetId, position: 1, canonicalId: played.id, count: 1 },
    });
    expect(await pruneAnswers(db, promptId, ['شيخ عثمان', 'معلا'])).toEqual({
      removed: ['شيخ عثمان'],
      played: ['معلا'],
    });
    expect(await db.canonicalAnswer.findUnique({ where: { id: stale.id } })).toBeNull();
    expect(await db.answerAlias.count({ where: { canonicalId: stale.id } })).toBe(0);
    expect(await db.canonicalAnswer.findUnique({ where: { id: played.id } })).not.toBeNull();
  });

  it('scales a long Wikidata list so the prompt priors sum to at most 1 (§8.4)', async () => {
    const { promptId } = await promptKeys(db, `it-${tag}-arab-city`);
    // 100 famous cities at 0.01 each would add 1 on top of the seeded priors.
    await db.canonicalAnswer.createMany({
      data: Array.from({ length: 100 }, (_, i) => ({
        promptId,
        display: `مدينة ${i}`,
        matchKey: `مدينه ${i}`,
        source: 'WIKIDATA' as const,
        sitelinks: 100,
        priorShare: 0.01,
      })),
    });
    expect(await rescaleSitelinkPriors(db, promptId)).toBeGreaterThan(0);
    const rows = await loadPriorRows(db, ['DRAFT']);
    const [rep] = checkPriors(rows.filter((r) => r.slug === `it-${tag}-arab-city`));
    expect(rep!.sum).toBeLessThanOrEqual(1);
    expect(rep!.sum).toBeGreaterThan(0.999);
    expect(rep!.missing).toEqual([]);
  });
});
