import { V0_PROMPTS } from '@anqa/content';
import { beforeEach, describe, expect, it } from 'vitest';
import { loadConfig } from '../config';
import { GameError, GameService } from './game';
import { PromptBook } from './prompt-book';

const T0 = Date.parse('2026-12-07T12:00:00Z');
const P1 = 'player-one-aaaa';
const P2 = 'player-two-bbbb';

let now = T0;
let game: GameService;

beforeEach(() => {
  now = T0;
  game = new GameService(loadConfig({}), V0_PROMPTS, () => now);
});

/** Starts a run for `player` and answers prompt 1 with `input`. */
function answerFirst(player: string, input: string) {
  const { runId } = game.startRun(player);
  game.showPrompt(runId, player, 1);
  return game.answer(runId, player, { n: 1, input });
}

function expectError(fn: () => unknown, status: number) {
  try {
    fn();
  } catch (e) {
    expect(e).toBeInstanceOf(GameError);
    expect((e as GameError).status).toBe(status);
    return;
  }
  throw new Error('expected GameError');
}

describe('today', () => {
  it('returns the day, reset time and 7 prompts', () => {
    const t = game.today();
    expect(t).toMatchObject({ date: '2026-12-07', dayNumber: 1, promptSeconds: 30 });
    expect(t.resetsAt).toBe('2026-12-07T21:00:00.000Z');
    expect(t.prompts).toHaveLength(7);
  });
});

describe('runs', () => {
  it('returns the same daily run for the same player', () => {
    const a = game.startRun(P1);
    const b = game.startRun(P1);
    expect(b.runId).toBe(a.runId);
    expect(game.startRun(P2).runId).not.toBe(a.runId);
  });

  it('hides runs from other players', () => {
    const { runId } = game.startRun(P1);
    expectError(() => game.showPrompt(runId, P2, 1), 404);
  });

  it('enforces prompt order', () => {
    const { runId } = game.startRun(P1);
    expectError(() => game.showPrompt(runId, P1, 2), 409);
  });
});

describe('answering', () => {
  it('accepts a seeded answer via alias and scores it', () => {
    const { runId } = game.startRun(P1);
    game.showPrompt(runId, P1, 1);
    now += 2000;
    const r = game.answer(runId, P1, { n: 1, input: 'cairo' });
    expect(r).toEqual({ status: 'accepted', display: 'القاهرة', tier: 'common', points: 10 });
  });

  it('asks to confirm a typo correction, then accepts it', () => {
    const { runId } = game.startRun(P1);
    game.showPrompt(runId, P1, 1);
    const first = game.answer(runId, P1, { n: 1, input: 'بيروط' });
    expect(first).toEqual({ status: 'correction', correction: { display: 'بيروت' } });
    const second = game.answer(runId, P1, { n: 1, input: 'بيروط', confirmCorrection: true });
    expect(second).toMatchObject({ status: 'accepted', display: 'بيروت' });
  });

  it('rejects empty input without consuming the prompt', () => {
    const { runId } = game.startRun(P1);
    game.showPrompt(runId, P1, 1);
    expect(game.answer(runId, P1, { n: 1, input: '  ' })).toEqual({
      status: 'invalid',
      reason: 'empty',
    });
    expect(game.answer(runId, P1, { n: 1, input: 'دبي' }).status).toBe('accepted');
  });

  it('enforces the letter rule', () => {
    const { runId } = game.startRun(P1);
    const n = V0_PROMPTS.findIndex((p) => p.letterRule) + 1;
    for (let p = 1; p < n; p++) {
      game.showPrompt(runId, P1, p);
      game.answer(runId, P1, { n: p, input: V0_PROMPTS[p - 1]!.answers[0]!.display });
    }
    game.showPrompt(runId, P1, n);
    expect(game.answer(runId, P1, { n, input: 'قطة' })).toEqual({
      status: 'invalid',
      reason: 'letter_rule',
    });
    expect(game.answer(runId, P1, { n, input: 'الجمل' })).toMatchObject({
      status: 'accepted',
      display: 'جمل',
    });
  });

  it('gives a never-seen answer a share tier only when TRUST_UNSEEN_ANSWERS=true', () => {
    game = new GameService(loadConfig({ TRUST_UNSEEN_ANSWERS: 'true' }), V0_PROMPTS, () => now);
    expect(answerFirst(P1, 'شفشاون')).toMatchObject({ display: 'شفشاون', tier: 'rare' });
  });

  it('accepts answers within the grace period and rejects late ones', () => {
    const { runId } = game.startRun(P1);
    game.showPrompt(runId, P1, 1);
    now += 32_000;
    expect(game.answer(runId, P1, { n: 1, input: 'دبي' }).status).toBe('accepted');

    game.showPrompt(runId, P1, 2);
    now += 33_001;
    expect(game.answer(runId, P1, { n: 2, input: 'كبسة' })).toEqual({ status: 'timeout' });
    expectError(() => game.answer(runId, P1, { n: 2, input: 'كبسة' }), 409);
  });

  it('forfeits an open prompt when moving on after its deadline', () => {
    const { runId } = game.startRun(P1);
    game.showPrompt(runId, P1, 1);
    now += 29_000;
    expectError(() => game.showPrompt(runId, P1, 2), 409);
    now += 1_001;
    expect(game.showPrompt(runId, P1, 2).position).toBe(2);
    expectError(() => game.answer(runId, P1, { n: 1, input: 'دبي' }), 409);
  });

  it('does not restart the timer when a prompt is shown again', () => {
    const { runId } = game.startRun(P1);
    const first = game.showPrompt(runId, P1, 1);
    now += 10_000;
    expect(game.showPrompt(runId, P1, 1).deadline).toBe(first.deadline);
  });
});

describe('validity (§8.3.1: only VALID answers score; anything else is rejected)', () => {
  it('never scores gibberish, even when 10 players type it', () => {
    for (const word of ['f', 'j', 'vdq', 'vfqj']) {
      for (let i = 0; i < 10; i++) {
        const r = answerFirst(`gibberish-${word}-${i}`, word);
        const reason = word.length < 3 ? 'too_short' : 'unknown_answer';
        expect(r).toEqual({ status: 'invalid', reason });
      }
    }
  });

  it('rejects a real answer missing from the list as unknown, even from 100 players', () => {
    for (let i = 0; i < 100; i++) {
      expect(answerFirst(`player-${i}`, 'شفشاون')).toEqual({
        status: 'invalid',
        reason: 'unknown_answer',
      });
    }
  });

  it('lets the player retry after an unknown answer, within the timer', () => {
    const { runId } = game.startRun(P1);
    game.showPrompt(runId, P1, 1);
    expect(game.answer(runId, P1, { n: 1, input: 'شفشاون' }).status).toBe('invalid');
    expect(game.answer(runId, P1, { n: 1, input: 'دبي' })).toMatchObject({ status: 'accepted' });
  });

  it('scores 0 (timeout) when no answer is accepted before the deadline', () => {
    const { runId } = game.startRun(P1);
    game.showPrompt(runId, P1, 1);
    game.answer(runId, P1, { n: 1, input: 'vdq' });
    now += 40_000;
    expect(game.answer(runId, P1, { n: 1, input: 'دبي' })).toEqual({ status: 'timeout' });
  });

  it('scores a seeded answer by share', () => {
    expect(answerFirst(P1, 'القاهرة')).toMatchObject({ tier: 'common', points: 10 });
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
  ] as const)('rejects %s (%s) without scoring or consuming the prompt', (input, reason) => {
    const { runId } = game.startRun(P1);
    game.showPrompt(runId, P1, 1);
    expect(game.answer(runId, P1, { n: 1, input })).toEqual({ status: 'invalid', reason });
    expect(game.answer(runId, P1, { n: 1, input: 'دبي' }).status).toBe('accepted');
  });

  it('rejects letter-less input before the letter rule and the lookup', () => {
    const { runId } = game.startRun(P1);
    const n = V0_PROMPTS.findIndex((p) => p.letterRule) + 1;
    for (let p = 1; p < n; p++) {
      game.showPrompt(runId, P1, p);
      game.answer(runId, P1, { n: p, input: V0_PROMPTS[p - 1]!.answers[0]!.display });
    }
    game.showPrompt(runId, P1, n);
    expect(game.answer(runId, P1, { n, input: '٣٠٠' })).toEqual({
      status: 'invalid',
      reason: 'no_letters',
    });
  });

  it('refuses to seed an answer or alias with no letters (it could never match)', () => {
    const base = V0_PROMPTS[0]!;
    expect(() => new PromptBook({ ...base, answers: [{ display: '٣٠٠', prior: 0.1 }] }, 1)).toThrow(
      /no letters/,
    );
    expect(
      () =>
        new PromptBook({ ...base, answers: [{ display: 'دبي', prior: 0.1, aliases: ['123'] }] }, 1),
    ).toThrow(/no letters/);
  });

  it('accepts a short answer that is in the seeded list (lg)', () => {
    const { runId } = game.startRun(P1);
    const n = V0_PROMPTS.findIndex((p) => p.slug === 'phone-brand') + 1;
    for (let p = 1; p < n; p++) {
      game.showPrompt(runId, P1, p);
      game.answer(runId, P1, { n: p, input: V0_PROMPTS[p - 1]!.answers[0]!.display });
    }
    game.showPrompt(runId, P1, n);
    expect(game.answer(runId, P1, { n, input: 'LG' })).toMatchObject({
      status: 'accepted',
      display: 'إل جي',
    });
  });

  it('scores an answer by share once it is promoted to VALID', () => {
    expect(answerFirst(P1, 'شفشاون')).toMatchObject({ reason: 'unknown_answer' });
    expect(game.promoteAnswer(1, 'شفشاون')).toBe(true);
    expect(answerFirst(P2, 'شفشاون')).toMatchObject({ tier: 'rare', points: 60 });
  });
});

describe('finish', () => {
  function playAll(player: string, inputs: string[]) {
    const { runId } = game.startRun(player);
    inputs.forEach((input, i) => {
      game.showPrompt(runId, player, i + 1);
      const r = game.answer(runId, player, { n: i + 1, input });
      if (r.status === 'correction')
        game.answer(runId, player, { n: i + 1, input, confirmCorrection: true });
    });
    return runId;
  }

  const answers = ['القاهرة', 'كشري', 'جوارب', 'سامسونج', 'شاي', 'جمل', 'محمد صلاح'];

  it('refuses to finish an incomplete run', () => {
    const { runId } = game.startRun(P1);
    expectError(() => game.finish(runId, P1), 409);
  });

  it('times out the last open prompt once its deadline passed', () => {
    const runId = playAll(P1, answers.slice(0, 6));
    game.showPrompt(runId, P1, 7);
    now += 40_000;
    const f = game.finish(runId, P1);
    expect(f.perPrompt[6]).toMatchObject({ outcome: 'timeout', points: 0, display: null });
  });

  it('computes score, band, histogram, others and top 5', () => {
    playAll(P1, answers);
    const runId = playAll(P2, answers);
    const f = game.finish(runId, P2);
    expect(f.score).toBe(70);
    expect(f.band).toBe('common');
    expect(f.sample).toBe(1);
    expect(f.histogram[2]).toBe(1);
    expect(f.perPrompt[0]).toMatchObject({ display: 'القاهرة', othersCount: 1 });
    expect(f.perPrompt[0]!.top5).toEqual([{ display: 'القاهرة', count: 2 }]);
  });

  it('is idempotent and counts each run once', () => {
    const runId = playAll(P1, answers);
    game.finish(runId, P1);
    expect(game.finish(runId, P1).sample).toBe(1);
    expect(game.startRun(P1)).toMatchObject({ finished: true, nextPosition: null });
  });

  it('starts a fresh day after the reset', () => {
    const before = game.startRun(P1).runId;
    now = Date.parse('2026-12-07T21:00:00Z');
    const after = game.startRun(P1);
    expect(after.dayNumber).toBe(2);
    expect(after.runId).not.toBe(before);
  });
});
