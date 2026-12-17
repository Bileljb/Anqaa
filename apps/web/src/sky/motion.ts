import { MAX_ALTITUDE } from '@anqa/shared';

/** Seconds the bird takes to rise to a new altitude after an answer. */
export const BIRD_RISE_S = 1.2;
/** Bird height as a fraction of the scene, from the top: at 0 m and at MAX_ALTITUDE. */
const BIRD_Y_AT_GROUND = 0.82;
/** Below the HUD, which covers roughly the top sixth on a phone. */
const BIRD_Y_AT_MAX = 0.22;

export const clamp01 = (v: number) => Math.min(1, Math.max(0, v));

export function easeOutCubic(t: number): number {
  return 1 - (1 - clamp01(t)) ** 3;
}

/** Altitude partway through a rise from `from` to `to`, `elapsed` seconds in. */
export function riseAltitude(from: number, to: number, elapsed: number): number {
  return from + (to - from) * easeOutCubic(elapsed / BIRD_RISE_S);
}

/**
 * Vertical centre of the bird (scene pixels) for an altitude: higher altitude, higher on
 * screen, kept so the whole sprite stays inside a scene `height` tall.
 */
export function birdY(altitude: number, height: number, spriteHeight: number): number {
  const a = clamp01(altitude / MAX_ALTITUDE);
  const y = height * (BIRD_Y_AT_GROUND + (BIRD_Y_AT_MAX - BIRD_Y_AT_GROUND) * a);
  const half = spriteHeight / 2;
  return Math.min(Math.max(y, half), height - half);
}
