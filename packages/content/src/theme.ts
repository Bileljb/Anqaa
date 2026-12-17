/**
 * Sky-theme colors (§9), shared by the web scene, the HTML UI and the contrast test.
 * Tier accents get brighter with rarity; every accent and the UI ink stay WCAG AA (4.5:1)
 * against every sky color the text can sit on (see theme.test.ts).
 */
import type { Outcome, ZoneId } from '@anqa/shared';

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

/** Party rooms (§9.2): one colour per seat, for the player's dot, bird and ruler marker. */
export const PARTY_SEAT_COLORS = ['#ff8a5c', '#5cc8ff', '#7ee081', '#ff7ac6', '#ffd447'] as const;

/** Secondary text and the warm accent, as in globals.css (`--color-ink-soft`, `--color-dawn`). */
export const INK_SOFT = '#b9c0d6';
export const DAWN = '#f6b25b';

/**
 * Sky colors per zone (§9.1), top and bottom of the screen. The scene blends neighbouring
 * zones across borders by altitude; every text color stays AA on each (theme.test.ts).
 */
export const ZONE_SKY: Readonly<Record<ZoneId, { top: string; bottom: string }>> = {
  clouds: { top: '#21173f', bottom: '#2b1415' }, // dusk: purple above, ember-orange below
  heights: { top: '#131544', bottom: '#1c1849' }, // deep indigo
  stars: { top: '#070b24', bottom: '#0e1434' }, // near-black navy
  throne: { top: '#030312', bottom: '#0a0a24' }, // darkest
};

/** Warm horizon glow over the lower sky in the clouds zone, at most this opaque. */
export const HORIZON_GLOW = '#7a3418';
export const HORIZON_GLOW_ALPHA = 0.35;

/** Pixel cloud tones (light top, shaded underside). */
export const CLOUD_LIGHT = '#c6b8e2';
export const CLOUD_SHADE = '#8a78b8';
/** Most a cloud shows behind the content column, so text over it stays AA. */
export const CLOUD_ALPHA_BEHIND_CONTENT = 0.12;

/** Throne-zone aurora bands: the legend gold and the rare teal, faint. */
export const AURORA_COLORS = [OUTCOME_COLOR.legend, OUTCOME_COLOR.rare] as const;
export const AURORA_ALPHA = 0.14;

/** Gold shimmer column behind the Anqa reveal, at most this opaque. */
export const SHIMMER_ALPHA = 0.12;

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
