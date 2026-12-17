/**
 * Party rooms (§9.2): private live rooms for 2–5 friends or family.
 *
 * Rooms live in this process's memory (one API instance; see the spec for when to move them to
 * Redis). Nothing runs on a timer: every request first advances the room to "now" (`tick`), so a
 * round that timed out or a reveal that ended moves on as soon as anyone asks. Clients poll the
 * room state about once a second.
 *
 * Scoring uses the solo validity gate and rarity tiers, scored against each answer's prior and
 * its all-time daily counts. Party answers are never counted: five friends typing the same answer
 * must not move the daily game's numbers.
 */
import { randomInt } from 'node:crypto';
import { BANNED_WORDS } from '@anqa/content';
import {
  answerShapeProblem,
  blendedShare,
  cleanNickname,
  findCorrection,
  foldKey,
  hasLetters,
  matchesLetterRule,
  normalizeAnswer,
  PARTY_AWAY_SECONDS,
  PARTY_MAX_PLAYERS,
  PARTY_MIN_PLAYERS,
  PARTY_REVEAL_SECONDS,
  PARTY_ROOM_TTL_SECONDS,
  PARTY_ROUNDS,
  pointsFor,
  ROOM_CODE_ALPHABET,
  ROOM_CODE_LENGTH,
  tierForShare,
  type Outcome,
  type PartyAnswerRequest,
  type PartyAnswerResponse,
  type PartyErrorCode,
  type PartyRoomView,
  type PartyRoundResult,
  type PartySeat,
  type PartyStatus,
  type TierId,
} from '@anqa/shared';
import type { Canonical, PromptContent } from './store';

/** A prompt a party can use: its content plus all-time daily counts (never changed here). */
export interface PartyPrompt extends PromptContent {
  counts: Map<string, number>;
  total: number;
}

/** Where party prompts come from (Postgres in production, memory in tests). */
export interface PartyPromptSource {
  /** Ids of prompts a party may use: never today's or a future daily set's. */
  partyPromptIds(): Promise<string[]>;
  /** The given prompts with their answers, aliases, INVALID keys and all-time counts. */
  loadPartyPrompts(ids: string[]): Promise<PartyPrompt[]>;
}

export class PartyError extends Error {
  constructor(
    readonly status: number,
    readonly code: PartyErrorCode,
  ) {
    super(code);
  }
}

export interface PartyConfig {
  promptSeconds: number;
  graceSeconds: number;
  minAnswerMs: number;
  priorWeight: number;
  /** Open rooms one IP may host at once. */
  maxRoomsPerIp: number;
  /** Open rooms in this process; creating more is refused (memory guard). */
  maxRooms: number;
}

export const DEFAULT_PARTY_LIMITS = { maxRoomsPerIp: 3, maxRooms: 2000 };

interface IndexedPrompt {
  content: PartyPrompt;
  byKey: Map<string, Canonical>;
  byId: Map<string, Canonical>;
}

interface Player {
  id: string;
  nickname: string;
  seat: PartySeat;
  joinedAt: number;
  lastSeen: number;
  score: number;
}

interface Answer {
  display: string;
  tier: TierId;
  points: number;
}

interface Room {
  code: string;
  hostId: string;
  creatorIp: string;
  maxPlayers: number;
  status: PartyStatus;
  players: Map<string, Player>;
  prompts: IndexedPrompt[];
  /** 0 in the lobby, else 1..prompts.length. */
  round: number;
  roundStartedAt: number;
  roundDeadline: number;
  revealUntil: number;
  /** Answers of the current round by player id. */
  answers: Map<string, Answer>;
  results: PartyRoundResult[] | null;
  roundWinners: string[];
  /** Prompt ids already played in this room, so a rematch picks new ones. */
  played: Set<string>;
  lastActivity: number;
  version: number;
}

const ms = (s: number) => s * 1000;

export class PartyService {
  private readonly rooms = new Map<string, Room>();
  private readonly bannedKeys: string[];

  constructor(
    private readonly config: PartyConfig,
    private readonly source: PartyPromptSource,
    private readonly now: () => number = Date.now,
  ) {
    this.bannedKeys = BANNED_WORDS.map((w) => normalizeAnswer(w)).flatMap((r) =>
      r.ok ? [r.key.replace(/\s/g, '')] : [],
    );
  }

  /** Creates a room with the caller as host and first player. */
  async create(
    playerId: string,
    ip: string,
    maxPlayers: number,
    nicknameInput: string,
  ): Promise<PartyRoomView> {
    this.sweep();
    if (
      !Number.isInteger(maxPlayers) ||
      maxPlayers < PARTY_MIN_PLAYERS ||
      maxPlayers > PARTY_MAX_PLAYERS
    )
      throw new PartyError(400, 'too_few');
    const nickname = this.nickname(nicknameInput);
    const open = [...this.rooms.values()];
    if (
      open.length >= this.config.maxRooms ||
      open.filter((r) => r.creatorIp === ip).length >= this.config.maxRoomsPerIp
    )
      throw new PartyError(429, 'too_many_rooms');

    const now = this.now();
    const room: Room = {
      code: this.newCode(),
      hostId: playerId,
      creatorIp: ip,
      maxPlayers,
      status: 'lobby',
      players: new Map(),
      prompts: [],
      round: 0,
      roundStartedAt: 0,
      roundDeadline: 0,
      revealUntil: 0,
      answers: new Map(),
      results: null,
      roundWinners: [],
      played: new Set(),
      lastActivity: now,
      version: 1,
    };
    room.players.set(playerId, {
      id: playerId,
      nickname,
      seat: 0,
      joinedAt: now,
      lastSeen: now,
      score: 0,
    });
    this.rooms.set(room.code, room);
    return this.view(room, playerId);
  }

  /** Joins the lobby. Someone already in the room (a reload, a second tab) just gets the view. */
  join(code: string, playerId: string, nicknameInput: string): PartyRoomView {
    const room = this.room(code, playerId);
    if (room.players.has(playerId)) return this.view(room, playerId);
    if (room.status !== 'lobby') throw new PartyError(409, 'started');
    if (room.players.size >= room.maxPlayers) throw new PartyError(409, 'full');
    const nickname = this.nickname(nicknameInput);
    if ([...room.players.values()].some((p) => p.nickname === nickname))
      throw new PartyError(409, 'nickname_taken');
    const taken = new Set([...room.players.values()].map((p) => p.seat));
    const seat = ([0, 1, 2, 3, 4] as const).find((s) => !taken.has(s))!;
    const now = this.now();
    room.players.set(playerId, {
      id: playerId,
      nickname,
      seat,
      joinedAt: now,
      lastSeen: now,
      score: 0,
    });
    this.changed(room);
    return this.view(room, playerId);
  }

  /** The room as `playerId` sees it; also their heartbeat. */
  state(code: string, playerId: string): PartyRoomView {
    const room = this.member(code, playerId);
    return this.view(this.touch(room, playerId), playerId);
  }

  /** Host only, in the lobby, with at least two players present. */
  async start(code: string, playerId: string): Promise<PartyRoomView> {
    const room = this.member(code, playerId);
    this.touch(room, playerId);
    if (room.hostId !== playerId) throw new PartyError(403, 'not_host');
    if (room.status !== 'lobby') throw new PartyError(409, 'started');
    if (this.present(room).length < PARTY_MIN_PLAYERS) throw new PartyError(409, 'too_few');
    await this.pickPrompts(room);
    for (const p of room.players.values()) p.score = 0;
    this.beginRound(room, 1);
    return this.view(room, playerId);
  }

  /** Host only, after the last round: same players, new prompts, back to the lobby. */
  rematch(code: string, playerId: string): PartyRoomView {
    const room = this.member(code, playerId);
    this.touch(room, playerId);
    if (room.hostId !== playerId) throw new PartyError(403, 'not_host');
    if (room.status !== 'finished') throw new PartyError(409, 'started');
    // Players who left while away do not hold a seat in the next game.
    for (const p of [...room.players.values()]) if (this.isAway(p)) room.players.delete(p.id);
    for (const p of room.players.values()) p.score = 0;
    Object.assign(room, {
      status: 'lobby',
      round: 0,
      prompts: [],
      answers: new Map(),
      results: null,
      roundWinners: [],
    });
    this.ensureHost(room);
    this.changed(room);
    return this.view(room, playerId);
  }

  leave(code: string, playerId: string): void {
    const room = this.rooms.get(code);
    if (!room?.players.delete(playerId)) return;
    if (room.players.size === 0) {
      this.rooms.delete(code);
      return;
    }
    this.ensureHost(room);
    this.changed(room);
    this.tick(room);
  }

  async answer(
    code: string,
    playerId: string,
    req: PartyAnswerRequest,
  ): Promise<PartyAnswerResponse> {
    const room = this.member(code, playerId);
    this.touch(room, playerId);
    if (room.status !== 'round') return { status: 'timeout' };
    const given = room.answers.get(playerId);
    // A repeated request (double tap, retry after a lost response) gets the same result.
    if (given) return { status: 'accepted', ...given };
    const now = this.now();
    if (now > room.roundDeadline + ms(this.config.graceSeconds)) return { status: 'timeout' };
    if (now - room.roundStartedAt < this.config.minAnswerMs)
      return { status: 'invalid', reason: 'too_fast' };

    const prompt = room.prompts[room.round - 1]!;
    const resolved = this.resolve(prompt, req.input, req.confirmCorrection === true);
    if (resolved.status !== 'match') return resolved;
    const { canonical } = resolved;
    const tier = tierForShare(
      blendedShare({
        count: prompt.content.counts.get(canonical.id) ?? 0,
        total: prompt.content.total,
        priorShare: canonical.priorShare,
        priorWeight: this.config.priorWeight,
      }),
    );
    const answer = { display: canonical.display, tier, points: pointsFor(tier) };
    room.answers.set(playerId, answer);
    this.changed(room);
    this.tick(room);
    return { status: 'accepted', ...answer };
  }

  /** Number of open rooms (for tests and logs). */
  get size(): number {
    return this.rooms.size;
  }

  // ---------------------------------------------------------------------------------------

  /** The solo resolution order (§8.3.1) against one prompt. */
  private resolve(
    prompt: IndexedPrompt,
    input: string,
    confirm: boolean,
  ):
    | { status: 'match'; canonical: Canonical }
    | Exclude<PartyAnswerResponse, { status: 'accepted' } | { status: 'timeout' }> {
    const normalized = normalizeAnswer(input);
    if (!normalized.ok) return { status: 'invalid', reason: normalized.reason };
    const { key } = normalized;
    if (!hasLetters(key)) return { status: 'invalid', reason: 'no_letters' };
    const { letterRule } = prompt.content;
    if (letterRule && !matchesLetterRule(key, letterRule))
      return { status: 'invalid', reason: 'letter_rule' };
    const known = prompt.byKey.get(key);
    if (known) return { status: 'match', canonical: known };
    const shape = answerShapeProblem(key);
    if (shape) return { status: 'invalid', reason: shape };
    if (prompt.content.invalid.has(key)) return { status: 'invalid', reason: 'invalid_answer' };
    const correction = findCorrection(key, this.correctionCandidates(prompt));
    if (!correction) return { status: 'invalid', reason: 'unknown_answer' };
    if (!confirm) return { status: 'correction', correction: { display: correction.display } };
    return { status: 'match', canonical: prompt.byId.get(correction.id) ?? correction };
  }

  /** Same targets as solo: answers with a prior or at least 5 counts, plus their aliases. */
  private correctionCandidates(prompt: IndexedPrompt): Canonical[] {
    const { answers, aliases, counts } = prompt.content;
    const popularity = (c: Canonical) => (counts.get(c.id) ?? 0) + (c.priorShare ?? 0) * 1000;
    const targets = answers
      .filter((c) => c.priorShare !== undefined || (counts.get(c.id) ?? 0) >= 5)
      .sort((a, b) => popularity(b) - popularity(a));
    const allowed = new Map(targets.map((c) => [c.id, c]));
    const aliasTargets = [...aliases].flatMap(([k, id]) => {
      const c = allowed.get(id);
      return c ? [{ ...c, key: k }] : [];
    });
    return [...targets, ...aliasTargets];
  }

  private async pickPrompts(room: Room): Promise<void> {
    const ids = await this.source.partyPromptIds();
    let fresh = ids.filter((id) => !room.played.has(id));
    // After many rematches every prompt was seen: start over rather than refuse.
    if (fresh.length < Math.min(PARTY_ROUNDS, ids.length)) {
      room.played.clear();
      fresh = ids;
    }
    if (fresh.length === 0) throw new PartyError(503, 'no_prompts');
    for (let i = fresh.length - 1; i > 0; i--) {
      const j = randomInt(i + 1);
      [fresh[i], fresh[j]] = [fresh[j]!, fresh[i]!];
    }
    const chosen = fresh.slice(0, PARTY_ROUNDS);
    const loaded = await this.source.loadPartyPrompts(chosen);
    const byId = new Map(loaded.map((p) => [p.promptId, p]));
    room.prompts = chosen.flatMap((id) => {
      const p = byId.get(id);
      return p && p.answers.length > 0 ? [indexPrompt(p)] : [];
    });
    if (room.prompts.length === 0) throw new PartyError(503, 'no_prompts');
    for (const p of room.prompts) room.played.add(p.content.promptId);
  }

  private beginRound(room: Room, n: number): void {
    const now = this.now();
    Object.assign(room, {
      status: 'round',
      round: n,
      roundStartedAt: now,
      roundDeadline: now + ms(this.config.promptSeconds),
      answers: new Map(),
      results: null,
      roundWinners: [],
    });
    this.changed(room);
  }

  /** Moves the room along to "now": closes a round, ends a reveal, drops an expired room. */
  private tick(room: Room): void {
    const now = this.now();
    if (room.status === 'round') {
      const present = this.present(room);
      const allIn = present.length > 0 && present.every((p) => room.answers.has(p.id));
      const timeUp = now > room.roundDeadline + ms(this.config.graceSeconds);
      if (allIn || timeUp) this.closeRound(room);
    }
    if (room.status === 'reveal' && now >= room.revealUntil) {
      if (room.round >= room.prompts.length) {
        room.status = 'finished';
        this.changed(room);
      } else this.beginRound(room, room.round + 1);
    }
  }

  private closeRound(room: Room): void {
    const results: PartyRoundResult[] = [...room.players.values()].map((p) => {
      const a = room.answers.get(p.id);
      if (a) p.score += a.points;
      return a
        ? { playerId: p.id, display: a.display, outcome: a.tier as Outcome, points: a.points }
        : { playerId: p.id, display: null, outcome: 'timeout', points: 0 };
    });
    const best = Math.max(0, ...results.map((r) => r.points));
    room.results = results;
    const top = best > 0 ? results.filter((r) => r.points === best) : [];
    // Everyone level is not a win for anyone.
    room.roundWinners = top.length === results.length ? [] : top.map((r) => r.playerId);
    room.status = 'reveal';
    room.revealUntil = this.now() + ms(PARTY_REVEAL_SECONDS);
    this.changed(room);
  }

  private view(room: Room, you: string): PartyRoomView {
    const inRound = room.status === 'round';
    const mine = inRound ? room.answers.get(you) : undefined;
    const showPrompt = room.status === 'round' || room.status === 'reveal';
    return {
      code: room.code,
      maxPlayers: room.maxPlayers,
      status: room.status,
      you,
      players: [...room.players.values()]
        .sort((a, b) => a.joinedAt - b.joinedAt)
        .map((p) => ({
          id: p.id,
          nickname: p.nickname,
          seat: p.seat,
          score: p.score,
          isHost: p.id === room.hostId,
          away: this.isAway(p),
          answered: inRound && room.answers.has(p.id),
        })),
      round: room.round,
      totalRounds: room.prompts.length || PARTY_ROUNDS,
      prompt: showPrompt ? (room.prompts[room.round - 1]?.content.textAr ?? null) : null,
      deadline:
        room.status === 'round'
          ? new Date(room.roundDeadline).toISOString()
          : room.status === 'reveal'
            ? new Date(room.revealUntil).toISOString()
            : null,
      serverNow: new Date(this.now()).toISOString(),
      results: room.status === 'reveal' || room.status === 'finished' ? room.results : null,
      roundWinners: room.status === 'reveal' || room.status === 'finished' ? room.roundWinners : [],
      yourAnswer: mine ?? null,
      version: room.version,
    };
  }

  /** The room, advanced to now; the requester's heartbeat first, so they never count as away. */
  private room(code: string, playerId?: string): Room {
    const room = this.rooms.get(code);
    if (!room || this.expired(room)) {
      if (room) this.rooms.delete(code);
      throw new PartyError(404, 'not_found');
    }
    if (playerId) this.touch(room, playerId);
    this.tick(room);
    return room;
  }

  private member(code: string, playerId: string): Room {
    const room = this.room(code, playerId);
    if (!room.players.has(playerId)) throw new PartyError(403, 'not_member');
    return room;
  }

  /** Heartbeat: a player coming back from away is a change everyone should see. */
  private touch(room: Room, playerId: string): Room {
    const p = room.players.get(playerId);
    if (!p) return room;
    const wasAway = this.isAway(p);
    p.lastSeen = this.now();
    room.lastActivity = p.lastSeen;
    if (wasAway) this.changed(room);
    return room;
  }

  private present(room: Room): Player[] {
    return [...room.players.values()].filter((p) => !this.isAway(p));
  }

  private isAway(p: Player): boolean {
    return this.now() - p.lastSeen > ms(PARTY_AWAY_SECONDS);
  }

  /** The host left: the next player who joined (present first) takes over. */
  private ensureHost(room: Room): void {
    if (room.players.has(room.hostId)) return;
    const order = [...room.players.values()].sort((a, b) => a.joinedAt - b.joinedAt);
    const next = order.find((p) => !this.isAway(p)) ?? order[0];
    if (next) room.hostId = next.id;
  }

  private changed(room: Room): void {
    room.version += 1;
    room.lastActivity = this.now();
  }

  private expired(room: Room): boolean {
    return this.now() - room.lastActivity > ms(PARTY_ROOM_TTL_SECONDS);
  }

  private sweep(): void {
    for (const [code, room] of this.rooms) if (this.expired(room)) this.rooms.delete(code);
  }

  private nickname(input: unknown): string {
    const clean = typeof input === 'string' ? cleanNickname(input) : null;
    if (!clean) throw new PartyError(400, 'bad_nickname');
    const norm = normalizeAnswer(clean);
    const squashed = norm.ok ? norm.key.replace(/\s/g, '') : clean.toLowerCase();
    if (this.bannedKeys.some((b) => b.length > 0 && squashed.includes(b)))
      throw new PartyError(400, 'bad_nickname');
    return clean;
  }

  private newCode(): string {
    for (;;) {
      let code = '';
      for (let i = 0; i < ROOM_CODE_LENGTH; i++)
        code += ROOM_CODE_ALPHABET[randomInt(ROOM_CODE_ALPHABET.length)];
      if (!this.rooms.has(code)) return code;
    }
  }
}

/** Lookup indexes for one prompt, with keys brought up to today's normalization (`foldKey`). */
function indexPrompt(p: PartyPrompt): IndexedPrompt {
  const answers = p.answers.map((a) => ({ ...a, key: foldKey(a.key) }));
  const byId = new Map(answers.map((a) => [a.id, a]));
  const byKey = new Map(answers.map((a) => [a.key, a]));
  for (const [alias, id] of p.aliases) {
    const c = byId.get(id);
    const k = foldKey(alias);
    if (c && !byKey.has(k)) byKey.set(k, c);
  }
  return {
    content: { ...p, answers, invalid: new Set([...p.invalid].map(foldKey)) },
    byKey,
    byId,
  };
}
