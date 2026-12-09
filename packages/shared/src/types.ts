/** API contract shared by apps/api and apps/web (PROJECT_SPEC §7). */
import type { Outcome } from './scoring';
import type { BandId, TierId } from './tiers.config';

export type RunMode = 'DAILY' | 'ARCHIVE' | 'UNLIMITED' | 'PACK' | 'PARTY';

/** Header carrying the anonymous device id (V0/V1; accounts arrive in V2). */
export const PLAYER_ID_HEADER = 'x-player-id';

export interface TodayResponse {
  date: string;
  dayNumber: number;
  /** ISO instant of the next daily reset. */
  resetsAt: string;
  promptSeconds: number;
  prompts: { position: number; text: string }[];
}

export interface StartRunRequest {
  mode: 'DAILY';
  /** Cloudflare Turnstile token (§8.7); required when the API has TURNSTILE_SECRET. */
  turnstileToken?: string;
}

export interface StartRunResponse {
  runId: string;
  dayNumber: number;
  /** Next position to play (1-based); `null` when every prompt is done. */
  nextPosition: number | null;
  finished: boolean;
}

export interface ShowPromptResponse {
  position: number;
  text: string;
  /** ISO instant after which the answer no longer counts (grace period excluded). */
  deadline: string;
  serverNow: string;
}

export interface AnswerRequest {
  n: number;
  input: string;
  /** Set when the player re-submits to accept the suggested correction. */
  confirmCorrection?: boolean;
}

export type InvalidReason =
  | 'empty'
  | 'too_long'
  | 'too_many_words'
  | 'too_short'
  | 'no_letters'
  | 'letter_rule'
  | 'invalid_answer'
  | 'unknown_answer'
  /** Sent sooner after the prompt was shown than a person could type (§8.7). */
  | 'too_fast';

export type AnswerResponse =
  | { status: 'invalid'; reason: InvalidReason }
  | { status: 'correction'; correction: { display: string } }
  | {
      status: 'accepted';
      display: string;
      tier: TierId;
      points: number;
      /** Signed receipt for this answer (§7). */
      receipt: string;
    }
  | { status: 'timeout' };

export interface PromptResult {
  position: number;
  prompt: string;
  /** Canonical display of the accepted answer; null on timeout. */
  display: string | null;
  outcome: Outcome;
  points: number;
  /** Other players who gave the same canonical answer today. */
  othersCount: number;
  top5: { display: string; count: number }[];
}

export interface FinishResponse {
  dayNumber: number;
  score: number;
  band: BandId;
  /** Better than this % of today's players (0–100). */
  percentile: number;
  histogram: number[];
  sample: number;
  perPrompt: PromptResult[];
  /** ISO instant of the next daily reset, for the next-set countdown. */
  resetsAt: string;
  /** Signed receipt for the final score (§7), for shares and leaderboards. */
  receipt: string;
}

/** Result-screen rating of today's set, 1–5 (§3.3). */
export interface FeedbackRequest {
  rating: number;
}

/** A player's idea for a future prompt (§3.3); see SUGGESTION_MAX_LENGTH. */
export interface SuggestRequest {
  text: string;
  turnstileToken?: string;
}

export const SUGGESTION_MAX_LENGTH = 200;

export interface ApiError {
  error: string;
}
