/**
 * Party rooms (§9.2): private live rooms for 2–5 friends or family. Shared limits, the room
 * code and nickname rules, and the API types.
 */
import type { Outcome } from './scoring';
import type { TierId } from './tiers.config';
import type { InvalidReason } from './types';

export const PARTY_MIN_PLAYERS = 2;
export const PARTY_MAX_PLAYERS = 5;
/** Rounds per party game (fewer when the prompt pool is smaller). */
export const PARTY_ROUNDS = 7;
/** How long everyone's answers stay on screen after a round. */
export const PARTY_REVEAL_SECONDS = 8;
/** A player with no request for this long is shown as away; rounds no longer wait for them. */
export const PARTY_AWAY_SECONDS = 10;
/** A room is deleted this long after its last activity. */
export const PARTY_ROOM_TTL_SECONDS = 2 * 60 * 60;
/** How often clients ask for the room state. */
export const PARTY_POLL_MS = 1000;
export const NICKNAME_MIN = 2;
export const NICKNAME_MAX = 16;

/** Room codes avoid look-alikes: no 0/O, 1/I/L. */
export const ROOM_CODE_ALPHABET = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
export const ROOM_CODE_LENGTH = 6;
const ROOM_CODE_RE = new RegExp(`^[${ROOM_CODE_ALPHABET}]{${ROOM_CODE_LENGTH}}$`);

/** Upper-cases and strips spaces and dashes, so «ab3 k7q» and "AB3-K7Q" both work. */
export function cleanRoomCode(input: string): string {
  return input.toUpperCase().replace(/[\s-]/g, '');
}

export function isRoomCode(code: string): boolean {
  return ROOM_CODE_RE.test(code);
}

/**
 * Collapses whitespace and trims. Returns null unless the result is NICKNAME_MIN..NICKNAME_MAX
 * characters of letters (any script), digits, spaces, `_` or `-`, with at least one letter.
 */
export function cleanNickname(input: string): string | null {
  const clean = input.replace(/\s+/g, ' ').trim();
  const length = [...clean].length;
  if (length < NICKNAME_MIN || length > NICKNAME_MAX) return null;
  if (!/^[\p{L}\p{M}\p{N} _-]+$/u.test(clean) || !/\p{L}/u.test(clean)) return null;
  return clean;
}

/** One of five fixed colours, by seat (0–4). */
export type PartySeat = 0 | 1 | 2 | 3 | 4;

export type PartyStatus = 'lobby' | 'round' | 'reveal' | 'finished';

export interface PartyPlayerView {
  id: string;
  nickname: string;
  seat: PartySeat;
  score: number;
  isHost: boolean;
  away: boolean;
  /** During a round: has answered (the answer itself stays hidden until the reveal). */
  answered: boolean;
}

export interface PartyRoundResult {
  playerId: string;
  /** null on timeout. */
  display: string | null;
  outcome: Outcome;
  points: number;
}

export interface PartyRoomView {
  code: string;
  maxPlayers: number;
  status: PartyStatus;
  /** The player this view was made for. */
  you: string;
  players: PartyPlayerView[];
  /** 1-based round number (0 in the lobby). */
  round: number;
  totalRounds: number;
  /** The current prompt, during a round and its reveal. */
  prompt: string | null;
  /** End of the current round (or of the reveal), ISO. */
  deadline: string | null;
  serverNow: string;
  /** Answers of the round just played, during the reveal and at the end. */
  results: PartyRoundResult[] | null;
  /** Round winners (highest points, timeouts excluded); ties share the win. */
  roundWinners: string[];
  /** Your own answer this round once accepted, so the input can lock. */
  yourAnswer: { display: string; tier: TierId; points: number } | null;
  /** Bumped on every change, so clients can skip redundant renders. */
  version: number;
}

export interface CreatePartyRequest {
  maxPlayers: number;
  nickname: string;
  turnstileToken?: string;
}

export interface JoinPartyRequest {
  nickname: string;
}

export interface PartyAnswerRequest {
  input: string;
  confirmCorrection?: boolean;
}

export type PartyAnswerResponse =
  | { status: 'accepted'; display: string; tier: TierId; points: number }
  | { status: 'correction'; correction: { display: string } }
  | { status: 'invalid'; reason: InvalidReason }
  | { status: 'timeout' };

/** Why a join or action was refused; the client shows a message per reason. */
export type PartyErrorCode =
  | 'not_found'
  | 'full'
  | 'started'
  | 'not_host'
  | 'not_member'
  | 'too_few'
  | 'bad_nickname'
  | 'nickname_taken'
  | 'too_many_rooms'
  | 'no_prompts';
