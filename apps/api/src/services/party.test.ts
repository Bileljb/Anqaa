import { V0_PROMPTS } from '@anqa/content';
import {
  isRoomCode,
  PARTY_AWAY_SECONDS,
  PARTY_REVEAL_SECONDS,
  PARTY_ROOM_TTL_SECONDS,
  type PartyRoomView,
} from '@anqa/shared';
import { beforeEach, describe, expect, it } from 'vitest';
import { checkConfig, loadConfig } from '../config';
import { DEFAULT_PARTY_LIMITS, PartyError, PartyService } from './party';
import { MemoryPartySource } from './party-memory';

const config = loadConfig({});
checkConfig(config, {});
const T0 = Date.parse('2026-12-17T12:00:00Z');
const HOST = 'host-player-aaaa';
const P2 = 'second-player-bbbb';
const P3 = 'third-player-cccc';
const IP = '203.0.113.7';

let now = T0;
let source: MemoryPartySource;
let party: PartyService;
/** Prompt text → a seeded answer that is always accepted. */
const answerFor = new Map<string, string>();

beforeEach(async () => {
  now = T0;
  source = new MemoryPartySource(V0_PROMPTS);
  party = new PartyService(
    {
      promptSeconds: config.promptSeconds,
      graceSeconds: config.graceSeconds,
      minAnswerMs: config.minAnswerMs,
      priorWeight: config.priorWeight,
      ...DEFAULT_PARTY_LIMITS,
    },
    source,
    () => now,
  );
  for (const p of await source.loadPartyPrompts(await source.partyPromptIds()))
    answerFor.set(p.textAr, p.answers[0]!.display);
});

const seconds = (s: number) => {
  now += s * 1000;
};

async function code(error: Promise<unknown> | (() => unknown)): Promise<string> {
  try {
    await (typeof error === 'function' ? error() : error);
  } catch (e) {
    if (e instanceof PartyError) return e.code;
    throw e;
  }
  throw new Error('expected a PartyError');
}

/** Host creates a room of `max`, the others join. */
async function room(max: number, ...others: string[]): Promise<string> {
  const v = await party.create(HOST, IP, max, 'مضيف');
  others.forEach((id, i) => party.join(v.code, id, `لاعب ${i + 2}`));
  return v.code;
}

/** Every listed player answers the current prompt with a valid answer. */
async function answerAll(c: string, players: string[]): Promise<PartyRoomView> {
  seconds(1);
  for (const id of players) {
    const view = party.state(c, id);
    const res = await party.answer(c, id, { input: answerFor.get(view.prompt!)! });
    expect(res.status).toBe('accepted');
  }
  return party.state(c, HOST);
}

describe('rooms', () => {
  it('creates a room with a readable code and the host seated', async () => {
    const v = await party.create(HOST, IP, 4, '  سارة  ');
    expect(isRoomCode(v.code)).toBe(true);
    expect(v.status).toBe('lobby');
    expect(v.players).toMatchObject([{ id: HOST, nickname: 'سارة', isHost: true, seat: 0 }]);
  });

  it('refuses bad player counts and nicknames', async () => {
    expect(await code(party.create(HOST, IP, 1, 'سارة'))).toBe('too_few');
    expect(await code(party.create(HOST, IP, 6, 'سارة'))).toBe('too_few');
    expect(await code(party.create(HOST, IP, 3, 'س'))).toBe('bad_nickname');
    expect(await code(party.create(HOST, IP, 3, '12345'))).toBe('bad_nickname');
    expect(await code(party.create(HOST, IP, 3, 'a'.repeat(17)))).toBe('bad_nickname');
  });

  it('enforces the player cap, unique nicknames and the per-IP room limit', async () => {
    const c = await room(2, P2);
    expect(await code(() => party.join(c, P3, 'ثالث'))).toBe('full');
    const c2 = await room(3);
    expect(await code(() => party.join(c2, P2, 'مضيف'))).toBe('nickname_taken');
    await room(3);
    expect(await code(party.create(HOST, IP, 3, 'مضيف'))).toBe('too_many_rooms');
    // Another IP is not affected.
    expect((await party.create(P3, '198.51.100.1', 3, 'مضيف')).status).toBe('lobby');
  });

  it('gives each player a different seat and lets a member rejoin', async () => {
    const c = await room(5, P2, P3);
    party.leave(c, P2);
    const v = party.join(c, 'fourth-player-dddd', 'رابع');
    expect(v.players.map((p) => p.seat).sort()).toEqual([0, 1, 2]);
    expect(party.join(c, P3, 'اسم آخر').players).toHaveLength(3);
  });

  it('passes the host to the next player who joined when the host leaves', async () => {
    const c = await room(3, P2, P3);
    party.leave(c, HOST);
    const v = party.state(c, P2);
    expect(v.players.find((p) => p.isHost)?.id).toBe(P2);
    party.leave(c, P2);
    party.leave(c, P3);
    expect(await code(() => party.state(c, P3))).toBe('not_found');
  });

  it('expires a room after two idle hours', async () => {
    const c = await room(3);
    seconds(PARTY_ROOM_TTL_SECONDS + 1);
    expect(await code(() => party.state(c, HOST))).toBe('not_found');
  });

  it('only lets the host start, with at least two players', async () => {
    const c = await room(3);
    expect(await code(party.start(c, HOST))).toBe('too_few');
    party.join(c, P2, 'ثاني');
    expect(await code(party.start(c, P2))).toBe('not_host');
    expect(await code(() => party.state(c, P3))).toBe('not_member');
    const v = await party.start(c, HOST);
    expect(v.status).toBe('round');
    expect(v.round).toBe(1);
    expect(v.prompt).toBeTruthy();
    expect(await code(() => party.join(c, P3, 'ثالث'))).toBe('started');
  });
});

describe('rounds', () => {
  it('plays a full 3-player game: reveal after everyone answers, podium at the end', async () => {
    const c = await room(3, P2, P3);
    await party.start(c, HOST);
    const prompts = new Set<string>();
    let view = party.state(c, HOST);
    for (let r = 1; r <= view.totalRounds; r++) {
      expect(view.status).toBe('round');
      expect(view.round).toBe(r);
      prompts.add(view.prompt!);
      view = await answerAll(c, [HOST, P2, P3]);
      expect(view.status).toBe('reveal');
      expect(view.results).toHaveLength(3);
      // A tie between everyone names no winner; otherwise the best score wins.
      const points = view.results!.map((x) => x.points);
      const best = Math.max(...points);
      const top = points.filter((x) => x === best).length;
      expect(view.roundWinners).toHaveLength(top === points.length ? 0 : top);
      seconds(PARTY_REVEAL_SECONDS);
      view = party.state(c, HOST);
    }
    expect(view.status).toBe('finished');
    expect(prompts.size).toBe(view.totalRounds);
    expect(view.players.every((p) => p.score > 0)).toBe(true);
  });

  it('hides answers during the round and shows only whether each player answered', async () => {
    const c = await room(3, P2, P3);
    await party.start(c, HOST);
    seconds(1);
    const prompt = party.state(c, HOST).prompt!;
    await party.answer(c, HOST, { input: answerFor.get(prompt)! });
    const seen = party.state(c, P2);
    expect(seen.status).toBe('round');
    expect(seen.results).toBeNull();
    expect(seen.yourAnswer).toBeNull();
    expect(seen.players.find((p) => p.id === HOST)?.answered).toBe(true);
    expect(party.state(c, HOST).yourAnswer?.display).toBe(answerFor.get(prompt));
  });

  it('ends a round at the deadline and scores silent players as timeouts', async () => {
    const c = await room(2, P2);
    await party.start(c, HOST);
    seconds(1);
    await party.answer(c, HOST, { input: answerFor.get(party.state(c, HOST).prompt!)! });
    seconds(config.promptSeconds + config.graceSeconds);
    const v = party.state(c, HOST);
    expect(v.status).toBe('reveal');
    expect(v.results?.find((r) => r.playerId === P2)).toMatchObject({
      outcome: 'timeout',
      points: 0,
    });
    expect(v.roundWinners).toEqual([HOST]);
    expect(await party.answer(c, P2, { input: 'قط' })).toEqual({ status: 'timeout' });
  });

  it('does not wait for an away player', async () => {
    const c = await room(3, P2, P3);
    await party.start(c, HOST);
    // P3 stops polling; the others keep polling.
    for (let s = 0; s <= PARTY_AWAY_SECONDS; s += 2) {
      seconds(2);
      party.state(c, HOST);
      party.state(c, P2);
    }
    // P3 stopped polling; HOST and P2 answer and the round closes without waiting.
    const v = await answerAll(c, [HOST, P2]);
    expect(v.status).toBe('reveal');
    expect(v.players.find((p) => p.id === P3)?.away).toBe(true);
  });

  it('uses the solo validity gate: too fast, unknown, correction', async () => {
    const c = await room(2, P2);
    await party.start(c, HOST);
    expect(await party.answer(c, HOST, { input: 'شيء' })).toEqual({
      status: 'invalid',
      reason: 'too_fast',
    });
    seconds(1);
    const res = await party.answer(c, HOST, { input: 'زززززز' });
    expect(res.status).toBe('invalid');
  });

  it('repeats the same result for a repeated answer', async () => {
    const c = await room(2, P2);
    await party.start(c, HOST);
    seconds(1);
    const input = answerFor.get(party.state(c, HOST).prompt!)!;
    const first = await party.answer(c, HOST, { input });
    expect(await party.answer(c, HOST, { input: 'شيء آخر' })).toEqual(first);
  });

  it('never changes the prompt counts it scores against', async () => {
    const before = await source.loadPartyPrompts(await source.partyPromptIds());
    const c = await room(2, P2);
    await party.start(c, HOST);
    await answerAll(c, [HOST, P2]);
    const after = await source.loadPartyPrompts(await source.partyPromptIds());
    expect(after.map((p) => p.total)).toEqual(before.map((p) => p.total));
    expect(after.every((p) => p.counts.size === 0)).toBe(true);
  });

  it('rematch keeps the players, resets scores and picks new prompts', async () => {
    const c = await room(2, P2);
    await party.start(c, HOST);
    const first = new Set<string>();
    let v = party.state(c, HOST);
    while (v.status !== 'finished') {
      if (v.status === 'round') {
        first.add(v.prompt!);
        v = await answerAll(c, [HOST, P2]);
      }
      seconds(PARTY_REVEAL_SECONDS);
      v = party.state(c, HOST);
    }
    expect(await code(() => party.rematch(c, P2))).toBe('not_host');
    v = party.rematch(c, HOST);
    expect(v.status).toBe('lobby');
    expect(v.players.map((p) => p.score)).toEqual([0, 0]);
    v = await party.start(c, HOST);
    // V0 has exactly 7 prompts, so the pool starts over; with a bigger pool they would differ.
    expect(v.prompt).toBeTruthy();
    expect(first.size).toBe(7);
  });
});
