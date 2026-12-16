import type { Outcome } from '@anqa/shared';

/** Synthesized reveal sounds (Web Audio, no files). Off by default (§9); the choice is per device. */
const KEY = 'anqa:sound';
/** C major pentatonic, one more note per rarer tier. */
const NOTES = [523.25, 587.33, 659.25, 783.99, 880, 1046.5];
const NOTE_COUNT: Record<Outcome, number> = {
  common: 1,
  familiar: 2,
  rare: 3,
  gem: 4,
  legend: 6,
  timeout: 0,
};

let ctx: AudioContext | null = null;

export function soundEnabled(): boolean {
  try {
    return localStorage.getItem(KEY) === '1';
  } catch {
    return false;
  }
}

export function setSoundEnabled(on: boolean): void {
  try {
    if (on) localStorage.setItem(KEY, '1');
    else localStorage.removeItem(KEY);
  } catch {
    // Storage blocked: the toggle still works for this page.
  }
  // Create the context inside the click so browsers allow audio.
  if (on) audio();
}

function audio(): AudioContext | null {
  if (typeof AudioContext === 'undefined') return null;
  ctx ??= new AudioContext();
  if (ctx.state === 'suspended') void ctx.resume();
  return ctx;
}

function tone(ac: AudioContext, freq: number, at: number, dur: number, type: OscillatorType) {
  const osc = ac.createOscillator();
  const gain = ac.createGain();
  osc.type = type;
  osc.frequency.value = freq;
  gain.gain.setValueAtTime(0.0001, at);
  gain.gain.exponentialRampToValueAtTime(0.12, at + 0.015);
  gain.gain.exponentialRampToValueAtTime(0.0001, at + dur);
  osc.connect(gain).connect(ac.destination);
  osc.start(at);
  osc.stop(at + dur + 0.02);
}

export function playOutcome(outcome: Outcome, enabled: boolean): void {
  if (!enabled) return;
  const ac = audio();
  if (!ac) return;
  const now = ac.currentTime + 0.01;
  if (outcome === 'timeout') {
    tone(ac, 220, now, 0.25, 'triangle');
    tone(ac, 164.81, now + 0.16, 0.35, 'triangle');
    return;
  }
  const step = outcome === 'legend' ? 0.06 : 0.08;
  NOTES.slice(0, NOTE_COUNT[outcome]).forEach((f, i) =>
    tone(ac, f, now + i * step, 0.3, outcome === 'common' ? 'sine' : 'triangle'),
  );
  if (outcome === 'legend') tone(ac, NOTES[5]! * 2, now + 0.4, 0.5, 'sine');
}
