/**
 * PrismaStore against a real Postgres (the Neon `test` branch). Runs only when TEST_DATABASE_URL
 * is set (see README); CI skips it. Each run creates its own prompts and a set on a far-future
 * date, and deletes them afterwards.
 */
import { randomUUID } from 'node:crypto';
import { V0_PROMPTS } from '@anqa/content';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { checkConfig, loadConfig } from '../config';
import { loadEnvFiles } from '../env';
import { MemoryCounters } from '../services/counters';
import { GameError, GameService } from '../services/game';
import { createDb, type Db } from './client';
import { PrismaStore } from './prisma-store';
import { upsertSeedPrompt } from './prompts';
import { toSeedRows } from './seed-data';

loadEnvFiles();
const url = process.env['TEST_DATABASE_URL'];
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
      await db.$transaction((tx) => upsertSeedPrompt(tx, row), { timeout: 60_000 });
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
    game = new GameService(config, store, counters, () => now);
  }, HOOK_TIMEOUT_MS);

  afterAll(async () => {
    if (!db) return;
    const runs = await db.run.findMany({ where: { dailySetId }, select: { id: true } });
    const runIds = runs.map((r) => r.id);
    await db.runAnswer.deleteMany({ where: { runId: { in: runIds } } });
    await db.run.deleteMany({ where: { id: { in: runIds } } });
    await db.player.deleteMany({ where: { id: { startsWith: `it-${tag}-` } } });
    await db.answerCount.deleteMany({ where: { dailySetId } });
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
});
