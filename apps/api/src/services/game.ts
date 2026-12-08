import { randomUUID } from 'node:crypto';
import { BANNED_WORDS, type SeedPrompt } from '@anqa/content';
import {
  answerShapeProblem,
  bandForScore,
  blendedShare,
  dayKey,
  dayNumberFor,
  displayForm,
  findCorrection,
  hasLetters,
  histogram,
  matchesLetterRule,
  nextResetAt,
  normalizeAnswer,
  percentileBetterThan,
  pointsFor,
  tierForShare,
  type AnswerRequest,
  type AnswerResponse,
  type FinishResponse,
  type Outcome,
  type ShowPromptResponse,
  type StartRunResponse,
  type TodayResponse,
} from '@anqa/shared';
import type { Config } from '../config';
import { PromptBook, type Canonical } from './prompt-book';

export class GameError extends Error {
  constructor(
    readonly status: number,
    message: string,
  ) {
    super(message);
  }
}

interface Slot {
  shownAt?: number;
  outcome?: Outcome;
  canonicalId?: string;
}

interface Run {
  id: string;
  playerId: string;
  slots: Slot[];
  score?: number;
}

interface DayState {
  key: string;
  dayNumber: number;
  books: PromptBook[];
  runs: Map<string, Run>;
  runIdByPlayer: Map<string, string>;
  finishedScores: number[];
}

const TOP_N = 5;

/** V0 game engine: one in-memory day, rebuilt at each daily reset (§14 V0.4). */
export class GameService {
  private state: DayState | undefined;
  private readonly bannedKeys: Set<string>;

  constructor(
    private readonly config: Config,
    private readonly prompts: readonly SeedPrompt[],
    private readonly now: () => number = Date.now,
  ) {
    this.bannedKeys = new Set(
      BANNED_WORDS.map((w) => normalizeAnswer(w)).flatMap((r) => (r.ok ? [r.key] : [])),
    );
  }

  today(): TodayResponse {
    const day = this.day();
    return {
      date: day.key,
      dayNumber: day.dayNumber,
      resetsAt: nextResetAt(new Date(this.now()), this.config.dayTz).toISOString(),
      promptSeconds: this.config.promptSeconds,
      prompts: day.books.map((b) => ({ position: b.position, text: b.prompt.textAr })),
    };
  }

  startRun(playerId: string): StartRunResponse {
    const day = this.day();
    const existing = day.runIdByPlayer.get(playerId);
    const run = existing ? day.runs.get(existing)! : this.createRun(day, playerId);
    const next = this.nextPosition(run);
    return {
      runId: run.id,
      dayNumber: day.dayNumber,
      nextPosition: next,
      finished: run.score !== undefined,
    };
  }

  showPrompt(runId: string, playerId: string, position: number): ShowPromptResponse {
    const run = this.run(runId, playerId);
    const slot = this.slot(run, position);
    this.forfeitPastDeadline(run);
    for (let p = 1; p < position; p++) {
      if (run.slots[p - 1]!.outcome === undefined)
        throw new GameError(409, 'previous prompt is still open');
    }
    if (slot.outcome !== undefined) throw new GameError(409, 'prompt already answered');
    slot.shownAt ??= this.now();
    return {
      position,
      text: this.day().books[position - 1]!.prompt.textAr,
      deadline: new Date(slot.shownAt + this.config.promptSeconds * 1000).toISOString(),
      serverNow: new Date(this.now()).toISOString(),
    };
  }

  answer(runId: string, playerId: string, req: AnswerRequest): AnswerResponse {
    const run = this.run(runId, playerId);
    const slot = this.slot(run, req.n);
    if (slot.shownAt === undefined) throw new GameError(409, 'prompt not shown yet');
    if (slot.outcome !== undefined) throw new GameError(409, 'prompt already answered');
    if (this.isExpired(slot)) {
      slot.outcome = 'timeout';
      return { status: 'timeout' };
    }

    const normalized = normalizeAnswer(req.input);
    if (!normalized.ok) return { status: 'invalid', reason: normalized.reason };
    const { key } = normalized;
    // Before any lookup: letter-less input (digits only) must never match an answer or alias.
    if (!hasLetters(key)) return { status: 'invalid', reason: 'no_letters' };
    const book = this.day().books[req.n - 1]!;
    const { letterRule } = book.prompt;
    if (letterRule && !matchesLetterRule(key, letterRule))
      return { status: 'invalid', reason: 'letter_rule' };

    let canonical = book.lookup(key);
    if (!canonical) {
      // Known answers skip this so short real ones (e.g. "lg") stay playable.
      const shape = answerShapeProblem(key);
      if (shape) return { status: 'invalid', reason: shape };
      const correction = findCorrection(key, book.correctionCandidates());
      if (correction && !req.confirmCorrection) {
        return { status: 'correction', correction: { display: correction.display } };
      }
      if (correction) canonical = correction;
      // Not in the game's list: rejected even if it is real (§8.3.1). The player may retry.
      else if (!this.config.trustUnseenAnswers)
        return { status: 'invalid', reason: 'unknown_answer' };
      else canonical = book.create(displayForm(req.input), key, 'VALID');
    }
    if (canonical.validity !== 'VALID') return { status: 'invalid', reason: 'invalid_answer' };

    const count = book.increment(canonical.id);
    const tier = tierForShare(
      blendedShare({
        count,
        total: book.total,
        priorShare: canonical.priorShare,
        priorWeight: this.config.priorWeight,
      }),
    );
    slot.outcome = tier;
    slot.canonicalId = canonical.id;
    return { status: 'accepted', display: canonical.display, tier, points: pointsFor(tier) };
  }

  /**
   * Adds `input` to today's list for prompt `position` as VALID, as an admin would from the review
   * queue (§8.3.1). V0 has no admin route; this is the engine hook V1 will expose.
   */
  promoteAnswer(position: number, input: string): boolean {
    const normalized = normalizeAnswer(input);
    const book = this.day().books[position - 1];
    if (!normalized.ok || !book) return false;
    book.promote(displayForm(input), normalized.key);
    return true;
  }

  finish(runId: string, playerId: string): FinishResponse {
    const day = this.day();
    const run = this.run(runId, playerId);
    this.forfeitPastDeadline(run);
    if (run.slots.some((s) => s.outcome === undefined))
      throw new GameError(409, 'run not finished');

    if (run.score === undefined) {
      run.score = run.slots.reduce((sum, s) => sum + pointsFor(s.outcome!), 0);
      day.finishedScores.push(run.score);
    }
    const isHidden = (c: Canonical) => this.bannedKeys.has(c.key);
    return {
      dayNumber: day.dayNumber,
      score: run.score,
      band: bandForScore(run.score),
      percentile: percentileBetterThan(run.score, day.finishedScores),
      histogram: histogram(day.finishedScores),
      sample: day.finishedScores.length,
      perPrompt: run.slots.map((s, i) => {
        const book = day.books[i]!;
        const canonical = s.canonicalId ? book.get(s.canonicalId) : undefined;
        return {
          position: i + 1,
          prompt: book.prompt.textAr,
          display: canonical?.display ?? null,
          outcome: s.outcome!,
          points: pointsFor(s.outcome!),
          othersCount: canonical ? book.count(canonical.id) - 1 : 0,
          top5: book.top(TOP_N, isHidden),
        };
      }),
    };
  }

  private day(): DayState {
    const key = dayKey(new Date(this.now()), this.config.dayTz);
    if (this.state?.key !== key) {
      this.state = {
        key,
        dayNumber: dayNumberFor(key, this.config.epochDay),
        books: this.prompts.map((p, i) => new PromptBook(p, i + 1)),
        runs: new Map(),
        runIdByPlayer: new Map(),
        finishedScores: [],
      };
    }
    return this.state;
  }

  private createRun(day: DayState, playerId: string): Run {
    const run: Run = { id: randomUUID(), playerId, slots: day.books.map(() => ({})) };
    day.runs.set(run.id, run);
    day.runIdByPlayer.set(playerId, run.id);
    return run;
  }

  private run(runId: string, playerId: string): Run {
    const run = this.day().runs.get(runId);
    // Same response for "unknown" and "not yours" so run ids cannot be probed.
    if (!run || run.playerId !== playerId) throw new GameError(404, 'run not found');
    return run;
  }

  private slot(run: Run, position: number): Slot {
    const slot = Number.isInteger(position) ? run.slots[position - 1] : undefined;
    if (!slot) throw new GameError(400, 'invalid prompt position');
    return slot;
  }

  /** Past deadline + grace: an answer arriving now no longer counts. */
  private isExpired(slot: Slot, graceSeconds = this.config.graceSeconds): boolean {
    if (slot.shownAt === undefined) return false;
    const limitMs = (this.config.promptSeconds + graceSeconds) * 1000;
    return this.now() - slot.shownAt > limitMs;
  }

  private expireOverdue(run: Run): void {
    for (const s of run.slots)
      if (s.outcome === undefined && this.isExpired(s)) s.outcome = 'timeout';
  }

  /**
   * Moving on (next prompt or finish) forfeits an open prompt whose deadline has passed, without
   * waiting for the grace period, which only exists for answers already in flight.
   */
  private forfeitPastDeadline(run: Run): void {
    for (const s of run.slots)
      if (s.outcome === undefined && this.isExpired(s, 0)) s.outcome = 'timeout';
  }

  private nextPosition(run: Run): number | null {
    this.expireOverdue(run);
    const i = run.slots.findIndex((s) => s.outcome === undefined);
    return i === -1 ? null : i + 1;
  }
}
