import { BANNED_WORDS } from '@anqa/content';
import {
  answerShapeProblem,
  bandForScore,
  blendedShare,
  dayKey,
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
import { signReceipt } from '../lib/receipt';
import type {
  Canonical,
  DayContent,
  GameStore,
  PromptContent,
  PromptCounts,
  RunState,
  SlotState,
} from './store';

export class GameError extends Error {
  constructor(
    readonly status: number,
    message: string,
  ) {
    super(message);
  }
}

const TOP_N = 5;
/** Minimum observed count before an answer without a prior becomes a typo-correction target (§8.2). */
const CORRECTION_MIN_COUNT = 5;
/** How long a loaded daily set is reused before re-reading it (admin changes show up after this). */
const DAY_CACHE_MS = 60_000;

/** One prompt of the day with lookup indexes. */
interface PromptIndex {
  content: PromptContent;
  byKey: Map<string, Canonical>;
  byId: Map<string, Canonical>;
}

interface Day {
  content: DayContent;
  prompts: PromptIndex[];
}

/** Daily-run engine (§7, §8.7). State lives in the GameStore; this class holds only a day cache. */
export class GameService {
  private cache: { date: string; loadedAt: number; day: Day | null } | undefined;
  private readonly bannedKeys: Set<string>;

  constructor(
    private readonly config: Config,
    private readonly store: GameStore,
    private readonly now: () => number = Date.now,
  ) {
    this.bannedKeys = new Set(
      BANNED_WORDS.map((w) => normalizeAnswer(w)).flatMap((r) => (r.ok ? [r.key] : [])),
    );
  }

  async today(): Promise<TodayResponse> {
    const { content } = await this.day();
    return {
      date: content.date,
      dayNumber: content.dayNumber,
      resetsAt: nextResetAt(new Date(this.now()), this.config.dayTz).toISOString(),
      promptSeconds: this.config.promptSeconds,
      prompts: content.prompts.map((p) => ({ position: p.position, text: p.textAr })),
    };
  }

  async startRun(playerId: string): Promise<StartRunResponse> {
    const day = await this.day();
    const run = await this.store.startRun(playerId, day.content.dailySetId, day.prompts.length);
    await this.settleExpired(run, this.config.graceSeconds);
    const open = run.slots.find((s) => s.tier === null);
    return {
      runId: run.id,
      dayNumber: day.content.dayNumber,
      nextPosition: open?.position ?? null,
      finished: run.finishedAt !== null,
    };
  }

  async showPrompt(runId: string, playerId: string, position: number): Promise<ShowPromptResponse> {
    const day = await this.day();
    const run = await this.run(day, runId, playerId);
    const slot = this.slot(run, position);
    await this.settleExpired(run, 0);
    if (run.slots.some((s) => s.position < position && s.tier === null))
      throw new GameError(409, 'previous prompt is still open');
    if (slot.tier !== null) throw new GameError(409, 'prompt already answered');
    const shownAt = await this.store.markShown(run.id, position, new Date(this.now()));
    return {
      position,
      text: day.prompts[position - 1]!.content.textAr,
      deadline: new Date(shownAt.getTime() + this.config.promptSeconds * 1000).toISOString(),
      serverNow: new Date(this.now()).toISOString(),
    };
  }

  async answer(runId: string, playerId: string, req: AnswerRequest): Promise<AnswerResponse> {
    const day = await this.day();
    const run = await this.run(day, runId, playerId);
    const slot = this.slot(run, req.n);
    if (slot.shownAt === null) throw new GameError(409, 'prompt not shown yet');
    if (slot.tier !== null) throw new GameError(409, 'prompt already answered');
    if (this.isExpired(slot, this.config.graceSeconds)) {
      await this.store.timeout(run.id, [req.n], new Date(this.now()));
      return { status: 'timeout' };
    }
    if (this.now() - slot.shownAt.getTime() < this.config.minAnswerMs)
      return { status: 'invalid', reason: 'too_fast' };

    const normalized = normalizeAnswer(req.input);
    if (!normalized.ok) return { status: 'invalid', reason: normalized.reason };
    const { key } = normalized;
    // Before any lookup: letter-less input (digits only) must never match an answer or alias.
    if (!hasLetters(key)) return { status: 'invalid', reason: 'no_letters' };
    const prompt = day.prompts[req.n - 1]!;
    const { letterRule } = prompt.content;
    if (letterRule && !matchesLetterRule(key, letterRule))
      return { status: 'invalid', reason: 'letter_rule' };

    let canonical = prompt.byKey.get(key);
    if (!canonical) {
      // Known answers skip this so short real ones (e.g. "lg") stay playable.
      const shape = answerShapeProblem(key);
      if (shape) return { status: 'invalid', reason: shape };
      const candidates = await this.correctionCandidates(day, prompt);
      const correction = findCorrection(key, candidates);
      // Not in the game's list: rejected even if it is real (§8.3.1). The player may retry.
      if (!correction) return { status: 'invalid', reason: 'unknown_answer' };
      if (!req.confirmCorrection)
        return { status: 'correction', correction: { display: correction.display } };
      canonical = correction;
    }

    const at = new Date(this.now());
    const limitMs = (this.config.promptSeconds + this.config.graceSeconds) * 1000;
    const priorShare = canonical.priorShare;
    const result = await this.store.accept(
      {
        runId: run.id,
        dailySetId: run.dailySetId,
        position: req.n,
        canonicalId: canonical.id,
        rawInput: req.input,
        at,
        shownAfter: new Date(at.getTime() - limitMs),
      },
      (count, total) => {
        const tier = tierForShare(
          blendedShare({ count, total, priorShare, priorWeight: this.config.priorWeight }),
        );
        return { tier, points: pointsFor(tier) };
      },
    );
    // Lost a race with another request for the same prompt (or the deadline passed meanwhile).
    if (!result) throw new GameError(409, 'prompt already answered');
    return {
      status: 'accepted',
      display: canonical.display,
      tier: result.tier,
      points: result.points,
      receipt: this.receipt(day, run, req.n, result.points),
    };
  }

  async finish(runId: string, playerId: string): Promise<FinishResponse> {
    const day = await this.day();
    const run = await this.run(day, runId, playerId);
    await this.settleExpired(run, 0);
    if (run.slots.some((s) => s.tier === null)) throw new GameError(409, 'run not finished');

    const total = run.slots.reduce((sum, s) => sum + s.points, 0);
    const score =
      run.finishedAt === null
        ? await this.store.finishRun(run.id, total, new Date(this.now()))
        : run.score;
    const scores = await this.store.finishedScores(run.dailySetId);
    const perPrompt = await Promise.all(
      run.slots.map(async (s) => {
        const prompt = day.prompts[s.position - 1]!;
        const counts = await this.store.counts(run.dailySetId, s.position);
        const canonical = s.canonicalId ? prompt.byId.get(s.canonicalId) : undefined;
        return {
          position: s.position,
          prompt: prompt.content.textAr,
          display: canonical?.display ?? null,
          outcome: s.tier as Outcome,
          points: s.points,
          othersCount: canonical ? (counts.byCanonical.get(canonical.id) ?? 1) - 1 : 0,
          top5: this.top(prompt, counts),
        };
      }),
    );
    return {
      dayNumber: day.content.dayNumber,
      score,
      band: bandForScore(score),
      percentile: percentileBetterThan(score, scores),
      histogram: histogram(scores),
      sample: scores.length,
      perPrompt,
      receipt: this.receipt(day, run, 0, score),
    };
  }

  /** Today's set, cached for DAY_CACHE_MS; 503 when none is scheduled. */
  private async day(): Promise<Day> {
    const now = this.now();
    const date = dayKey(new Date(now), this.config.dayTz);
    if (this.cache?.date !== date || now - this.cache.loadedAt > DAY_CACHE_MS) {
      const content = await this.store.loadDay(date);
      this.cache = { date, loadedAt: now, day: content && index(content) };
    }
    if (!this.cache.day) throw new GameError(503, 'no set today');
    return this.cache.day;
  }

  private async run(day: Day, runId: string, playerId: string): Promise<RunState> {
    const run = await this.store.getRun(runId, day.prompts.length);
    // Same response for "unknown", "not yours" and "another day" so run ids cannot be probed.
    if (!run || run.playerId !== playerId || run.dailySetId !== day.content.dailySetId)
      throw new GameError(404, 'run not found');
    return run;
  }

  private slot(run: RunState, position: number): SlotState {
    const slot = Number.isInteger(position) ? run.slots[position - 1] : undefined;
    if (!slot) throw new GameError(400, 'invalid prompt position');
    return slot;
  }

  /** Past deadline + `graceSeconds`: an answer arriving now no longer counts. */
  private isExpired(slot: SlotState, graceSeconds: number): boolean {
    if (slot.shownAt === null) return false;
    const limitMs = (this.config.promptSeconds + graceSeconds) * 1000;
    return this.now() - slot.shownAt.getTime() > limitMs;
  }

  /**
   * Times out open prompts past their deadline. Moving on (next prompt or finish) uses no grace:
   * the grace period only exists for answers already in flight.
   */
  private async settleExpired(run: RunState, graceSeconds: number): Promise<void> {
    const expired = run.slots.filter((s) => s.tier === null && this.isExpired(s, graceSeconds));
    if (expired.length === 0) return;
    await this.store.timeout(
      run.id,
      expired.map((s) => s.position),
      new Date(this.now()),
    );
    for (const s of expired) Object.assign(s, { tier: 'timeout', points: 0 });
  }

  /** Seeded answers plus well-established ones, most popular first. */
  private async correctionCandidates(day: Day, prompt: PromptIndex): Promise<Canonical[]> {
    const { answers } = prompt.content;
    const needsCounts = answers.some((a) => a.priorShare === undefined);
    const counts = needsCounts
      ? (await this.store.counts(day.content.dailySetId, prompt.content.position)).byCanonical
      : new Map<string, number>();
    const popularity = (c: Canonical) => (counts.get(c.id) ?? 0) + (c.priorShare ?? 0) * 1000;
    return answers
      .filter((c) => c.priorShare !== undefined || (counts.get(c.id) ?? 0) >= CORRECTION_MIN_COUNT)
      .sort((a, b) => popularity(b) - popularity(a));
  }

  /** Most-chosen answers by real counts (priors excluded), without banned words. */
  private top(prompt: PromptIndex, counts: PromptCounts) {
    return [...counts.byCanonical.entries()]
      .map(([id, count]) => ({ c: prompt.byId.get(id), count }))
      .filter((x): x is { c: Canonical; count: number } => x.c !== undefined && x.count > 0)
      .filter(({ c }) => !this.bannedKeys.has(c.key))
      .sort((a, b) => b.count - a.count)
      .slice(0, TOP_N)
      .map(({ c, count }) => ({ display: c.display, count }));
  }

  private receipt(day: Day, run: RunState, round: number, score: number): string {
    return signReceipt(
      {
        v: 1,
        scope: 'daily',
        dayNumber: day.content.dayNumber,
        round,
        playerId: run.playerId,
        runId: run.id,
        score,
        issuedAt: Math.floor(this.now() / 1000),
      },
      this.config.receiptSecret,
    );
  }
}

function index(content: DayContent): Day {
  return {
    content,
    prompts: content.prompts.map((p) => {
      const byId = new Map(p.answers.map((a) => [a.id, a]));
      const byKey = new Map(p.answers.map((a) => [a.key, a]));
      for (const [alias, id] of p.aliases) {
        const c = byId.get(id);
        if (c && !byKey.has(alias)) byKey.set(alias, c);
      }
      return { content: p, byKey, byId };
    }),
  };
}
