'use client';

import {
  METERS_PER_POINT,
  PROMPTS_PER_DAY,
  pointsFor,
  zoneCrossed,
  type FinishResponse,
} from '@anqa/shared';
import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type FormEvent,
  type KeyboardEvent,
} from 'react';
import dynamic from 'next/dynamic';
import Link from 'next/link';
import { fmt, ar } from '@/i18n/ar';
import { api, ApiError } from '@/lib/api';
import { track } from '@/lib/analytics';
import { emptyProgress, loadProgress, saveProgress, type RunProgress } from '@/lib/run-progress';
import { useReducedMotion } from '@/lib/reduced-motion';
import { playOutcome, setSoundEnabled, soundEnabled } from '@/lib/sound';
import { turnstileToken } from '@/lib/turnstile';
import type { SkyHandle } from '@/sky/SkyScene';
import { AltitudeRuler, Hud } from './Hud';
import { Results } from './Results';
import { Sprite } from './Sprite';
import { TierReveal, type RevealResult } from './TierReveal';
import { Timer } from './Timer';

// Canvas sky, loaded after the page so it stays out of the initial bundle (§9 budget).
const SkyScene = dynamic(() => import('@/sky/SkyScene'), { ssr: false });

type Phase =
  | { kind: 'loading' }
  | { kind: 'error' }
  | { kind: 'noSet' }
  | { kind: 'prompt'; n: number; text: string; deadlineMs: number; totalMs: number }
  | { kind: 'reveal'; n: number; result: RevealResult }
  | { kind: 'results'; data: FinishResponse };

const MAX_INPUT = 64;
const RETRY_DELAY_MS = 1200;

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

export function Game() {
  const [phase, setPhase] = useState<Phase>({ kind: 'loading' });
  const [input, setInput] = useState('');
  const [message, setMessage] = useState<string | null>(null);
  const [pending, setPending] = useState<{ input: string; display: string } | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [outcomes, setOutcomes] = useState<RunProgress>(emptyProgress);
  const scene = useRef<SkyHandle | null>(null);
  const onSceneReady = useCallback((handle: SkyHandle | null) => {
    scene.current = handle;
  }, []);
  const reducedMotion = useReducedMotion();
  const [sound, setSound] = useState(soundEnabled);
  const runId = useRef<string | null>(null);
  const booted = useRef(false);
  const soundRef = useRef(sound);

  const fail = useCallback(() => setPhase({ kind: 'error' }), []);

  /** `justPlayed` is false when an already finished run is reopened (not a new completion). */
  const finish = useCallback(async (justPlayed: boolean) => {
    setPhase({ kind: 'loading' });
    const data = await api.finish(runId.current!);
    if (justPlayed) track({ name: 'run_finish', data: { score: data.score } });
    setOutcomes(data.perPrompt.map((p) => p.outcome));
    setPhase({ kind: 'results', data });
  }, []);

  const showPrompt = useCallback(async (n: number) => {
    setPhase({ kind: 'loading' });
    let res;
    try {
      res = await api.show(runId.current!, n);
    } catch (e) {
      // Our clock may run slightly ahead of the server's; give the previous deadline time to pass.
      if (!(e instanceof ApiError && e.status === 409)) throw e;
      await sleep(RETRY_DELAY_MS);
      res = await api.show(runId.current!, n);
    }
    const clockOffset = Date.parse(res.serverNow) - Date.now();
    const deadlineMs = Date.parse(res.deadline) - clockOffset;
    setInput('');
    setMessage(null);
    setPending(null);
    setPhase({
      kind: 'prompt',
      n,
      text: res.text,
      deadlineMs,
      totalMs: Math.max(deadlineMs - Date.now(), 1),
    });
  }, []);

  const boot = useCallback(async () => {
    try {
      setPhase({ kind: 'loading' });
      const run = await api.start(await turnstileToken());
      runId.current = run.runId;
      setOutcomes(loadProgress(run.runId));
      if (run.finished || run.nextPosition === null) {
        await finish(!run.finished);
        return;
      }
      if (run.nextPosition === 1) track({ name: 'run_start' });
      await showPrompt(run.nextPosition);
    } catch (e) {
      // 503: no set is scheduled for today yet.
      if (e instanceof ApiError && e.status === 503) setPhase({ kind: 'noSet' });
      else fail();
    }
  }, [fail, finish, showPrompt]);

  useEffect(() => {
    if (booted.current) return;
    booted.current = true;
    void boot();
  }, [boot]);

  const next = useCallback(
    async (fromN: number) => {
      try {
        if (fromN >= PROMPTS_PER_DAY) await finish(true);
        else await showPrompt(fromN + 1);
      } catch {
        fail();
      }
    },
    [fail, finish, showPrompt],
  );

  useEffect(() => {
    soundRef.current = sound;
  }, [sound]);

  // Once per settled prompt, whichever path settled it: analytics, HUD progress, sound, scene.
  const revealed = phase.kind === 'reveal' ? phase : null;
  useEffect(() => {
    if (!revealed) return;
    const tier = revealed.result === 'timeout' ? 'timeout' : revealed.result.tier;
    track({ name: 'prompt_answered', data: { tier } });
    setOutcomes((prev) => {
      const updated = prev.map((o, i) => (i === revealed.n - 1 ? tier : o));
      if (runId.current) saveProgress(runId.current, updated);
      return updated;
    });
    playOutcome(tier, soundRef.current);
    if (tier === 'gem' || tier === 'legend') scene.current?.play(tier);
  }, [revealed]);

  const toggleSound = useCallback((on: boolean) => {
    setSoundEnabled(on);
    setSound(on);
  }, []);

  function onExpire() {
    // An in-flight answer decides the outcome.
    if (phase.kind !== 'prompt' || submitting) return;
    // A «هل تقصد…؟» the player left untouched is taken as their answer; the request lands in
    // the server's grace period. An edited input means they wanted something else: timeout.
    if (pending !== null && pending.input === input) {
      void send(phase.n, phase.deadlineMs, input, true, true);
      return;
    }
    setPhase({ kind: 'reveal', n: phase.n, result: 'timeout' });
  }

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (phase.kind !== 'prompt' || submitting) return;
    const confirmCorrection = pending !== null && pending.input === input;
    await send(phase.n, phase.deadlineMs, input, confirmCorrection, false);
  }

  /** `auto`: the confirm is sent by the timer, not the player (shown on the reveal). */
  async function send(
    n: number,
    deadlineMs: number,
    text: string,
    confirmCorrection: boolean,
    auto: boolean,
  ): Promise<void> {
    setSubmitting(true);
    try {
      const res = await api.answer(runId.current!, { n, input: text, confirmCorrection });
      const expired = Date.now() >= deadlineMs;
      switch (res.status) {
        case 'accepted':
          setPhase({
            kind: 'reveal',
            n,
            result: {
              tier: res.tier,
              display: res.display,
              points: res.points,
              autoConfirmed: auto,
            },
          });
          break;
        case 'timeout':
          setPhase({ kind: 'reveal', n, result: 'timeout' });
          break;
        case 'correction':
          // Submitted just before time ran out: nothing was edited, so take the suggestion.
          if (expired && !confirmCorrection) {
            setSubmitting(false);
            await send(n, deadlineMs, text, true, true);
            return;
          }
          if (expired) setPhase({ kind: 'reveal', n, result: 'timeout' });
          setPending({ input: text, display: res.correction.display });
          setMessage(fmt(ar.play.correction, { display: res.correction.display }));
          break;
        case 'invalid':
          if (expired) setPhase({ kind: 'reveal', n, result: 'timeout' });
          setPending(null);
          setMessage(ar.invalid[res.reason]);
          break;
      }
    } catch (err) {
      if (err instanceof ApiError && err.status === 409) void boot();
      else if (Date.now() >= deadlineMs) setPhase({ kind: 'reveal', n, result: 'timeout' });
      else setMessage(ar.play.error);
    } finally {
      setSubmitting(false);
    }
  }

  function onKeyDown(e: KeyboardEvent<HTMLInputElement>) {
    // Enter while an IME is composing confirms the composition; it must not submit (§9).
    if (e.key === 'Enter' && (e.nativeEvent.isComposing || e.keyCode === 229)) e.preventDefault();
  }

  const score =
    phase.kind === 'results'
      ? phase.data.score
      : outcomes.reduce((sum, o) => sum + (o ? pointsFor(o) : 0), 0);
  const altitude = score * METERS_PER_POINT;
  const inRun = phase.kind === 'prompt' || phase.kind === 'reveal';
  const ruler = inRun || phase.kind === 'results';

  // An answer that lifts the bird into a higher zone: one banner, for the highest zone (§9.1).
  const revealing = phase.kind === 'reveal';
  const shownAltitude = useRef<number | null>(null);
  useEffect(() => {
    const before = shownAltitude.current;
    shownAltitude.current = altitude;
    if (before === null || !revealing) return;
    const zone = zoneCrossed(before, altitude);
    if (zone) scene.current?.play('zone-crossing', zone);
  }, [altitude, revealing]);

  return (
    <>
      {/* Stays mounted across all prompts and the results, so the bird keeps its altitude. */}
      <SkyScene altitude={altitude} reducedMotion={reducedMotion} onReady={onSceneReady} />
      {ruler && <AltitudeRuler altitude={altitude} />}
      {/* Where the ruler sits in the page gutter (narrow screens), keep the cards clear of it. */}
      <div className={`flex flex-1 flex-col ${ruler ? 'max-[500px]:pe-2' : ''}`}>
        {inRun && (
          <div className="mb-6">
            <Hud
              score={score}
              altitude={altitude}
              outcomes={outcomes}
              current={phase.n}
              sound={sound}
              onSound={toggleSound}
            />
          </div>
        )}
        {renderPhase()}
      </div>
    </>
  );

  function renderPhase() {
    if (phase.kind === 'loading') {
      return <p className="m-auto text-ink-soft">{ar.play.loading}</p>;
    }

    if (phase.kind === 'noSet') {
      return (
        <div className="m-auto flex flex-col items-center gap-4 text-center">
          <Sprite id="player" frame={1} size={96} />
          <p className="text-lg">{ar.play.noSet}</p>
          <Link href="/" className="text-ink-soft underline underline-offset-4 hover:text-ink">
            {ar.results.home}
          </Link>
        </div>
      );
    }

    if (phase.kind === 'error') {
      return (
        <div className="m-auto flex flex-col items-center gap-4 text-center">
          <p>{ar.play.error}</p>
          <button
            type="button"
            onClick={() => void boot()}
            className="rounded-xl bg-white/10 px-5 py-3 font-bold"
          >
            {ar.play.retry}
          </button>
        </div>
      );
    }

    if (phase.kind === 'results') return <Results data={phase.data} />;

    if (phase.kind === 'reveal') {
      return (
        <TierReveal
          key={phase.n}
          result={phase.result}
          isLast={phase.n >= PROMPTS_PER_DAY}
          onNext={() => void next(phase.n)}
        />
      );
    }

    return (
      <div className="flex flex-1 flex-col gap-8">
        <header className="flex items-center justify-between gap-4">
          <p className="text-sm text-ink-soft">
            {fmt(ar.play.promptOf, { n: phase.n, total: PROMPTS_PER_DAY })}
          </p>
          <Timer deadlineMs={phase.deadlineMs} totalMs={phase.totalMs} onExpire={onExpire} />
        </header>

        <h1 className="text-3xl leading-relaxed font-extrabold">{phase.text}</h1>

        <form onSubmit={submit} className="flex flex-col gap-3">
          <input
            // Remount per prompt so autofocus applies each time.
            key={phase.n}
            autoFocus
            dir="auto"
            enterKeyHint="send"
            autoComplete="off"
            autoCorrect="off"
            spellCheck={false}
            maxLength={MAX_INPUT}
            value={input}
            onChange={(e) => {
              setInput(e.target.value);
              if (message && !pending) setMessage(null);
            }}
            onKeyDown={onKeyDown}
            placeholder={ar.play.placeholder}
            aria-label={ar.play.placeholder}
            aria-describedby="answer-message"
            className="w-full rounded-2xl border-2 border-white/15 bg-night/40 px-5 py-4 text-xl outline-none placeholder:text-ink-soft/60 focus:border-dawn"
          />
          <p id="answer-message" aria-live="polite" className="min-h-6 text-dawn">
            {message}
          </p>
          <button
            type="submit"
            disabled={submitting}
            className="w-full rounded-2xl bg-flame px-6 py-4 text-xl font-bold text-night transition hover:bg-dawn disabled:opacity-60 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-dawn"
          >
            {ar.play.submit}
          </button>
        </form>
      </div>
    );
  }
}
