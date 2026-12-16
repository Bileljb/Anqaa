/**
 * Sky-theme colors (§9), shared by the web scene, the HTML UI and the contrast test.
 * Tier accents get brighter with rarity; every accent and the UI ink stay WCAG AA (4.5:1)
 * against every sky color the text can sit on (see theme.test.ts).
 */
import type { Outcome } from '@anqa/shared';

/** Accent per outcome: muted for common tiers, bright for rare ones. */
export const OUTCOME_COLOR: Readonly<Record<Outcome, string>> = {
  common: '#a9b4c8',
  familiar: '#8ccbf0',
  rare: '#3ef0c0',
  gem: '#d39bff',
  legend: '#ffb238',
  timeout: '#b4bccf',
};

/** Glow strength per outcome (0 = none): common tiers barely glow, the Anqa blazes. */
export const OUTCOME_GLOW: Readonly<Record<Outcome, number>> = {
  common: 0.15,
  familiar: 0.3,
  rare: 0.75,
  gem: 0.85,
  legend: 1,
  timeout: 0,
};

export const INK = '#f4efe6';

/**
 * Sky gradient keyframes by altitude fraction (0 = ground, 1 = 7000 m): the color at the top
 * and at the bottom of the screen. Dusk at the ground, deep indigo, then near-black with stars.
 */
export const SKY_STOPS: ReadonlyArray<{ at: number; top: string; bottom: string }> = [
  { at: 0, top: '#1d1a45', bottom: '#4b2950' },
  { at: 0.35, top: '#151744', bottom: '#2c2160' },
  { at: 0.7, top: '#0b0d30', bottom: '#1b1a52' },
  { at: 1, top: '#04051a', bottom: '#10123f' },
];

/** Warm horizon glow drawn over the bottom of the sky near the ground. */
export const HORIZON_GLOW = '#5c2a46';

export function hexToRgb(hex: string): [number, number, number] {
  const n = parseInt(hex.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

function luminance(hex: string): number {
  const [r, g, b] = hexToRgb(hex).map((c) => {
    const s = c / 255;
    return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
  }) as [number, number, number];
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

/** WCAG contrast ratio between two `#rrggbb` colors. */
export function contrast(a: string, b: string): number {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x) as [number, number];
  return (hi + 0.05) / (lo + 0.05);
}
