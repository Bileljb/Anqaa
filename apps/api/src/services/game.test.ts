import { V0_PROMPTS } from '@anqa/content';
import { beforeEach, describe, expect, it } from 'vitest';
import { checkConfig, loadConfig } from '../config';
import { verifyReceipt } from '../lib/receipt';
import { GameError, GameService } from './game';
import { MemoryCounters } from './counters';
import { dayFromSeeds, MemoryStore } from './memory-store';
import { RejectLog, type RejectCount } from './reject-log';
import type { DayContent } from './store';

const T0 = Date.parse('2026-12-07T12:00:00Z');
const P1 = 'player-one-aaaa';
const P2 = 'player-two-bbbb';
const config = loadConfig({});
checkConfig(config, {});

let now = T0;
let game: GameService;
let counters: MemoryCounters;
let rejects: RejectLog;
let days: Map<string, DayContent>;
const sink = {
  saved: [] as RejectCount[],
  async saveRejects(rows: RejectCount[]) {
    sink.saved.push(...rows);
  },
};

beforeEach(() => {
  now = T0;
  sink.saved = [];
  days = new Map();
  // Same object per date, so tests can edit the day (e.g. mark a key INVALID).
  const store = new MemoryStore((date) => {
    if (!days.has(date)) days.set(date, dayFromSeeds(date, config.epochDay, V0_PROMPTS));
    return days.get(date)!;
  });
  counters = new MemoryCounters();
  rejects = new RejectLog(sink);
  game = new GameService(config, { store, counters, rejects }, () => now);
});

/** Shows prompt `n`, then lets a human-like second pass (§8.7 refuses answers under 400 ms). */
async function show(runId: string, player: string, n: number) {
  const r = await game.showPrompt(runId, player, n);
  now += 1000;
  return r;
}

/** Starts a run for `player` and answers prompt 1 with `input`. */
async function answerFirst(player: string, input: string) {
  const { runId } = await game.startRun(player);
  await show(runId, player, 1);
  return game.answer(runId, player, { n: 1, input });
}

/** Answers prompts 1..n-1 with their first seeded answer and shows prompt n. */
async function advanceTo(runId: string, player: string, n: number) {
  for (let p = 1; p < n; p++) {
    await show(runId, player, p);
    await game.answer(runId, player, { n: p, input: V0_PROMPTS[p - 1]!.answers[0]!.display });
  }
  await show(runId, player, n);
}

async function expectError(promise: Promise<unknown>, status: number) {
  const err = await promise.then(
    () => undefined,
    (e: unknown) => e,
  );
  expect(err).toBeInstanceOf(GameError);
  expect((err as GameError).status).toBe(status);
}

describe('today', () => {
  it('returns the day, reset time and 7 prompts', async () => {
    const t = await game.today();
    expect(t).toMatchObject({ date: '2026-12-07', dayNumber: 1, promptSeconds: 30 });
    expect(t.resetsAt).toBe('2026-12-07T21:00:00.000Z');
    expect(t.prompts).toHaveLength(7);
  });

  it('answers 503 when no set is scheduled', async () => {
    game = new GameService(
      config,
      { store: new MemoryStore(() => null), counters: new MemoryCounters() },
      () => now,
    );
    await expectError(game.today(), 503);
    await expectError(game.startRun(P1), 503);
  });
});

describe('runs', () => {
  it('returns the same daily run for the same player', async () => {
    const a = await game.startRun(P1);
    const b = await game.startRun(P1);
    expect(b.runId).toBe(a.runId);
    expect((await game.startRun(P2)).runId).not.toBe(a.runId);
  });

  it('hides runs from other players', async () => {
    const { runId } = await game.startRun(P1);
    await expectError(game.showPrompt(runId, P2, 1), 404);
    await expectError(game.showPrompt('no-such-run', P1, 1), 404);
  });

  it('enforces prompt order', async () => {
    const { runId } = await game.startRun(P1);
    await expectError(game.showPrompt(runId, P1, 2), 409);
    await expectError(game.showPrompt(runId, P1, 8), 400);
  });
});

describe('answering', () => {
  it('accepts a seeded answer via alias and scores it', async () => {
    const { runId } = await game.startRun(P1);
    await show(runId, P1, 1);
    now += 1000;
    const r = await game.answer(runId, P1, { n: 1, input: 'cairo' });
    expect(r).toMatchObject({ status: 'accepted', display: 'القاهرة', tier: 'common', points: 10 });
  });

  it('offers a correction one edit from an alias, then scores the answer it belongs to', async () => {
    const { runId } = await game.startRun(P1);
    await show(runId, P1, 1);
    expect(await game.answer(runId, P1, { n: 1, input: 'cairp' })).toEqual({
      status: 'correction',
      correction: { display: 'القاهرة' },
    });
    const r = await game.answer(runId, P1, { n: 1, input: 'cairp', confirmCorrection: true });
    expect(r).toMatchObject({ status: 'accepted', display: 'القاهرة' });
  });

  it('matches answers and aliases stored before repeated ي/و were collapsed', async () => {
    const day = dayFromSeeds('2026-12-07', config.epochDay, V0_PROMPTS);
    const city = day.prompts[0]!;
    city.answers.push({ id: 'old-key', display: 'سوسييداد', key: 'سوسييداد', priorShare: 0.001 });
    city.aliases.set('داوودي', 'old-key');
    days.set('2026-12-07', day);
    expect(await answerFirst(P1, 'سوسيداد')).toMatchObject({
      status: 'accepted',
      display: 'سوسييداد',
    });
    expect(await answerFirst('player-two-bbbb', 'داودي')).toMatchObject({
      status: 'accepted',
      display: 'سوسييداد',
    });
  });

  it('signs a receipt for the answer', async () => {
    const r = await answerFirst(P1, 'القاهرة');
    if (r.status !== 'accepted') throw new Error('expected accepted');
    expect(verifyReceipt(r.receipt, config.receiptSecret)).toMatchObject({
      scope: 'daily',
      dayNumber: 1,
      round: 1,
      playerId: P1,
      score: 10,
    });
  });

  it('refuses answers sent faster than a person could type (§8.7)', async () => {
    const { runId } = await game.startRun(P1);
    await game.showPrompt(runId, P1, 1);
    now += 399;
    expect(await game.answer(runId, P1, { n: 1, input: 'دبي' })).toEqual({
      status: 'invalid',
      reason: 'too_fast',
    });
    now += 1;
    expect((await game.answer(runId, P1, { n: 1, input: 'دبي' })).status).toBe('accepted');
  });

  it('accepts only one of two answers racing for the same prompt', async () => {
    const { runId } = await game.startRun(P1);
    await show(runId, P1, 1);
    const results = await Promise.allSettled([
      game.answer(runId, P1, { n: 1, input: 'دبي' }),
      game.answer(runId, P1, { n: 1, input: 'القاهرة' }),
    ]);
    expect(results.filter((r) => r.status === 'fulfilled')).toHaveLength(1);
    const rejected = results.find((r) => r.status === 'rejected');
    expect((rejected as PromiseRejectedResult).reason).toMatchObject({ status: 409 });
  });

  it('asks to confirm a typo correction, then accepts it', async () => {
    const { runId } = await game.startRun(P1);
    await show(runId, P1, 1);
    const first = await game.answer(runId, P1, { n: 1, input: 'بيروط' });
    expect(first).toEqual({ status: 'correction', correction: { display: 'بيروت' } });
    const second = await game.answer(runId, P1, {
      n: 1,
      input: 'بيروط',
      confirmCorrection: true,
    });
    expect(second).toMatchObject({ status: 'accepted', display: 'بيروت' });
  });

  it('rejects empty input without consuming the prompt', async () => {
    const { runId } = await game.startRun(P1);
    await show(runId, P1, 1);
    expect(await game.answer(runId, P1, { n: 1, input: '  ' })).toEqual({
      status: 'invalid',
      reason: 'empty',
    });
    expect((await game.answer(runId, P1, { n: 1, input: 'دبي' })).status).toBe('accepted');
  });

  it('enforces the letter rule', async () => {
    const { runId } = await game.startRun(P1);
    const n = V0_PROMPTS.findIndex((p) => p.letterRule) + 1;
    await advanceTo(runId, P1, n);
    expect(await game.answer(runId, P1, { n, input: 'قطة' })).toEqual({
      status: 'invalid',
      reason: 'letter_rule',
    });
    expect(await game.answer(runId, P1, { n, input: 'الجمل' })).toMatchObject({
      status: 'accepted',
      display: 'جمل',
    });
  });

  it('accepts answers within the grace period and rejects late ones (replay included)', async () => {
    const { runId } = await game.startRun(P1);
    await show(runId, P1, 1);
    now += 32_000;
    expect((await game.answer(runId, P1, { n: 1, input: 'دبي' })).status).toBe('accepted');

    await show(runId, P1, 2);
    now += 32_001;
    expect(await game.answer(runId, P1, { n: 2, input: 'كبسة' })).toEqual({ status: 'timeout' });
    await expectError(game.answer(runId, P1, { n: 2, input: 'كبسة' }), 409);
  });

  it('forfeits an open prompt when moving on after its deadline', async () => {
    const { runId } = await game.startRun(P1);
    await show(runId, P1, 1);
    now += 28_000;
    await expectError(game.showPrompt(runId, P1, 2), 409);
    now += 1_001;
    expect((await game.showPrompt(runId, P1, 2)).position).toBe(2);
    await expectError(game.answer(runId, P1, { n: 1, input: 'دبي' }), 409);
  });

  it('does not restart the timer when a prompt is shown again', async () => {
    const { runId } = await game.startRun(P1);
    const first = await show(runId, P1, 1);
    now += 10_000;
    expect((await game.showPrompt(runId, P1, 1)).deadline).toBe(first.deadline);
  });
});

describe('validity (§8.3.1: only VALID answers score; anything else is rejected)', () => {
  it('never scores gibberish, even when 10 players type it', async () => {
    for (const word of ['f', 'j', 'vdq', 'vfqj']) {
      for (let i = 0; i < 10; i++) {
        const r = await answerFirst(`gibberish-${word}-${i}`, word);
        const reason = word.length < 3 ? 'too_short' : 'unknown_answer';
        expect(r).toEqual({ status: 'invalid', reason });
      }
    }
  });

  it('rejects a real answer missing from the list as unknown, even from 100 players', async () => {
    for (let i = 0; i < 100; i++) {
      expect(await answerFirst(`player-${i}`, 'شفشاون')).toEqual({
        status: 'invalid',
        reason: 'unknown_answer',
      });
    }
  });

  it('lets the player retry after an unknown answer, within the timer', async () => {
    const { runId } = await game.startRun(P1);
    await show(runId, P1, 1);
    expect((await game.answer(runId, P1, { n: 1, input: 'شفشاون' })).status).toBe('invalid');
    expect(await game.answer(runId, P1, { n: 1, input: 'دبي' })).toMatchObject({
      status: 'accepted',
    });
  });

  it('scores 0 (timeout) when no answer is accepted before the deadline', async () => {
    const { runId } = await game.startRun(P1);
    await show(runId, P1, 1);
    await game.answer(runId, P1, { n: 1, input: 'vdq' });
    now += 40_000;
    expect(await game.answer(runId, P1, { n: 1, input: 'دبي' })).toEqual({ status: 'timeout' });
  });

  it('scores a seeded answer by share', async () => {
    expect(await answerFirst(P1, 'القاهرة')).toMatchObject({ tier: 'common', points: 10 });
  });

  it.each([
    ['f', 'too_short'],
    ['ج', 'too_short'],
    ['ab', 'too_short'],
    ['', 'empty'],
    ['😀🔥', 'empty'],
    ['123', 'no_letters'],
    ['٣٠٠', 'no_letters'],
    ['😀 123', 'no_letters'],
  ] as const)('rejects %s (%s) without scoring or consuming the prompt', async (input, reason) => {
    const { runId } = await game.startRun(P1);
    await show(runId, P1, 1);
    expect(await game.answer(runId, P1, { n: 1, input })).toEqual({ status: 'invalid', reason });
    expect((await game.answer(runId, P1, { n: 1, input: 'دبي' })).status).toBe('accepted');
  });

  it('rejects letter-less input before the letter rule and the lookup', async () => {
    const { runId } = await game.startRun(P1);
    const n = V0_PROMPTS.findIndex((p) => p.letterRule) + 1;
    await advanceTo(runId, P1, n);
    expect(await game.answer(runId, P1, { n, input: '٣٠٠' })).toEqual({
      status: 'invalid',
      reason: 'no_letters',
    });
  });

  it('accepts a short answer that is in the seeded list (lg)', async () => {
    const { runId } = await game.startRun(P1);
    const n = V0_PROMPTS.findIndex((p) => p.slug === 'phone-brand') + 1;
    await advanceTo(runId, P1, n);
    expect(await game.answer(runId, P1, { n, input: 'LG' })).toMatchObject({
      status: 'accepted',
      display: 'إل جي',
    });
  });
});

describe('V1 acceptance: validity on 3 prompts (§14 V1.11)', () => {
  it.each([
    [1, 'دبي', 'قزبلونة', 'بيروط', 'بيروت'],
    [2, 'كشري', 'فلجتارو', 'شاورمي', 'شاورما'],
    [5, 'قهوة', 'زقنبوط', 'كابيتشينو', 'كابتشينو'],
  ] as const)(
    'prompt %i: real answer scores, made-up word is rejected, typo asks to confirm',
    async (n, real, madeUp, typo, corrected) => {
      const { runId } = await game.startRun(P1);
      await advanceTo(runId, P1, n);
      expect(await game.answer(runId, P1, { n, input: madeUp })).toEqual({
        status: 'invalid',
        reason: 'unknown_answer',
      });
      expect(await game.answer(runId, P1, { n, input: typo })).toEqual({
        status: 'correction',
        correction: { display: corrected },
      });
      expect(await game.answer(runId, P1, { n, input: real })).toMatchObject({
        status: 'accepted',
      });
    },
  );
});

describe('review queue and cached verdicts (§8.3.1)', () => {
  it('logs unknown answers by normalized key, never raw input', async () => {
    await answerFirst(P1, 'شَفْشاون');
    await answerFirst(P2, 'شفشاون');
    await answerFirst('player-three-cc', 'دبي');
    await rejects.flush();
    expect(sink.saved).toEqual([{ promptId: 'arab-city', key: 'شفشاون', count: 2 }]);
  });

  it('answers an admin-INVALID key with «غير صالح», before any typo correction', async () => {
    await game.today();
    // One edit from بيروت: would otherwise be offered as a correction.
    days.get('2026-12-07')!.prompts[0]!.invalid.add('بيروط');
    expect(await answerFirst(P1, 'بيروط')).toEqual({ status: 'invalid', reason: 'invalid_answer' });
    await rejects.flush();
    expect(sink.saved).toEqual([{ promptId: 'arab-city', key: 'بيروط', count: 1 }]);
  });
});

describe('live scoring (§8.5, §8.6)', () => {
  it('frees the prompt when counting fails, so the player can retry', async () => {
    const { runId } = await game.startRun(P1);
    await show(runId, P1, 1);
    const increment = counters.increment.bind(counters);
    counters.increment = () => Promise.reject(new Error('redis down'));
    await expect(game.answer(runId, P1, { n: 1, input: 'دبي' })).rejects.toThrow('redis down');
    counters.increment = increment;
    expect((await game.answer(runId, P1, { n: 1, input: 'دبي' })).status).toBe('accepted');
    expect((await counters.counts('set-2026-12-07', 1)).total).toBe(1);
  });

  describe('scores against the counts before the player’s own answer', () => {
    /** Prompt 1 gains an answer with a 0.0002 prior. */
    beforeEach(() => {
      const prompts = V0_PROMPTS.map((p, i) =>
        i === 0 ? { ...p, answers: [...p.answers, { display: 'شنقيط', prior: 0.0002 }] } : p,
      );
      const store = new MemoryStore((date) => dayFromSeeds(date, config.epochDay, prompts));
      game = new GameService(config, { store, counters, rejects }, () => now);
    });

    it('gives the first player on an empty prompt the prior, so 0.0002 is legend', async () => {
      expect(await answerFirst(P1, 'شنقيط')).toMatchObject({ tier: 'legend', points: 100 });
    });

    it('still counts every answer', async () => {
      await answerFirst(P1, 'شنقيط');
      await answerFirst(P2, 'شنقيط');
      await answerFirst('player-three-cc', 'القاهرة');
      const { byCanonical, total } = await counters.counts('set-2026-12-07', 1);
      expect(total).toBe(3);
      expect([...byCanonical.values()].sort()).toEqual([1, 2]);
    });

    it('counts two racing first answers once each, and only one sees an empty prompt', async () => {
      const results = await Promise.all([answerFirst(P1, 'شنقيط'), answerFirst(P2, 'شنقيط')]);
      const { byCanonical, total } = await counters.counts('set-2026-12-07', 1);
      expect(total).toBe(2);
      expect([...byCanonical.values()]).toEqual([2]);
      // Before-counts (0, 0) → 0.0002 legend; (1, 1) → (1 + 0.04) / 201 ≈ 0.0052 rare.
      expect(results.map((r) => r.status === 'accepted' && r.tier).sort()).toEqual([
        'legend',
        'rare',
      ]);
    });
  });

  it('scores against current counts: a rare answer gets common as players pick it', async () => {
    // The least likely seeded answer to prompt 1 starts rare (prior blending, PRIOR_WEIGHT=200).
    const rarest = [...V0_PROMPTS[0]!.answers].sort((a, b) => a.prior - b.prior)[0]!;
    const first = await answerFirst('early-bird-0000', rarest.display);
    const points: number[] = [];
    for (let i = 0; i < 30; i++) {
      const r = await answerFirst(`crowd-player-${String(i).padStart(4, '0')}`, rarest.display);
      if (r.status === 'accepted') points.push(r.points);
    }
    expect(first).toMatchObject({ status: 'accepted' });
    expect(points).toHaveLength(30);
    expect(points.at(-1)).toBe(10);
    expect(first.status === 'accepted' && first.points).toBeGreaterThan(points.at(-1)!);
    // Never goes back up while the count only grows.
    for (let i = 1; i < points.length; i++) expect(points[i]).toBeLessThanOrEqual(points[i - 1]!);
  });
});

describe('finish', () => {
  async function playAll(player: string, inputs: string[]) {
    const { runId } = await game.startRun(player);
    for (const [i, input] of inputs.entries()) {
      await show(runId, player, i + 1);
      const r = await game.answer(runId, player, { n: i + 1, input });
      if (r.status === 'correction')
        await game.answer(runId, player, { n: i + 1, input, confirmCorrection: true });
    }
    return runId;
  }

  const answers = ['القاهرة', 'كشري', 'جوارب', 'سامسونج', 'شاي', 'جمل', 'محمد صلاح'];

  it('refuses to finish an incomplete run', async () => {
    const { runId } = await game.startRun(P1);
    await expectError(game.finish(runId, P1), 409);
  });

  it('times out the last open prompt once its deadline passed', async () => {
    const runId = await playAll(P1, answers.slice(0, 6));
    await show(runId, P1, 7);
    now += 40_000;
    const f = await game.finish(runId, P1);
    expect(f.perPrompt[6]).toMatchObject({ outcome: 'timeout', points: 0, display: null });
  });

  it('computes score, band, histogram, others, top 5 and a signed receipt', async () => {
    await playAll(P1, answers);
    const runId = await playAll(P2, answers);
    const f = await game.finish(runId, P2);
    expect(f.score).toBe(70);
    expect(f.band).toBe('common');
    expect(f.sample).toBe(1);
    expect(f.histogram[2]).toBe(1);
    expect(f.perPrompt[0]).toMatchObject({ display: 'القاهرة', othersCount: 1 });
    expect(f.perPrompt[0]!.top5).toEqual([{ display: 'القاهرة', count: 2 }]);
    expect(f.resetsAt).toBe('2026-12-07T21:00:00.000Z');
    expect(verifyReceipt(f.receipt, config.receiptSecret)).toMatchObject({
      round: 0,
      runId,
      score: 70,
    });
  });

  it('is idempotent and counts each run once', async () => {
    const runId = await playAll(P1, answers);
    await game.finish(runId, P1);
    expect((await game.finish(runId, P1)).sample).toBe(1);
    expect(await game.startRun(P1)).toMatchObject({ finished: true, nextPosition: null });
  });

  it("starts a fresh day after the reset and hides yesterday's run", async () => {
    const before = (await game.startRun(P1)).runId;
    now = Date.parse('2026-12-07T21:00:00Z');
    const after = await game.startRun(P1);
    expect(after.dayNumber).toBe(2);
    expect(after.runId).not.toBe(before);
    await expectError(game.showPrompt(before, P1, 1), 404);
  });
});
