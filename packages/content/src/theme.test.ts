import { describe, expect, it } from 'vitest';
import {
  AURORA_ALPHA,
  AURORA_COLORS,
  CLOUD_ALPHA_BEHIND_CONTENT,
  CLOUD_LIGHT,
  DAWN,
  HORIZON_GLOW,
  HORIZON_GLOW_ALPHA,
  INK,
  INK_SOFT,
  OUTCOME_COLOR,
  SHIMMER_ALPHA,
  ZONE_SKY,
  contrast,
  hexToRgb,
} from './theme';

/** `fg` painted at `alpha` over `bg`, as `#rrggbb`. */
function over(bg: string, fg: string, alpha: number): string {
  const [b, f] = [hexToRgb(bg), hexToRgb(fg)];
  const mixed = b.map((c, i) => Math.round(c + (f[i]! - c) * alpha));
  return `#${mixed.map((c) => c.toString(16).padStart(2, '0')).join('')}`;
}

const TEXT: [string, string][] = [
  ['ink', INK],
  ['ink-soft', INK_SOFT],
  ['dawn', DAWN],
  ...Object.entries(OUTCOME_COLOR),
];
/** Results rows and answer panels sit on a 5% white card. */
const CARD = 0.05;

/** Every background text can sit on in a zone: sky, plus a capped cloud, plus a card. */
function backgrounds(zone: keyof typeof ZONE_SKY): string[] {
  const { top, bottom } = ZONE_SKY[zone];
  const skies = [top, bottom];
  if (zone === 'clouds') skies.push(over(bottom, HORIZON_GLOW, HORIZON_GLOW_ALPHA));
  if (zone === 'throne') for (const c of AURORA_COLORS) skies.push(over(top, c, AURORA_ALPHA));
  return skies.flatMap((sky) => {
    const clouded = over(sky, CLOUD_LIGHT, CLOUD_ALPHA_BEHIND_CONTENT);
    return [sky, clouded, over(sky, '#ffffff', CARD), over(clouded, '#ffffff', CARD)];
  });
}

describe('theme', () => {
  it.each(Object.keys(ZONE_SKY) as (keyof typeof ZONE_SKY)[])(
    'keeps all text AA over the %s zone, with clouds and cards',
    (zone) => {
      for (const bg of backgrounds(zone))
        for (const [name, color] of TEXT)
          expect(contrast(color, bg), `${name} on ${bg}`).toBeGreaterThanOrEqual(4.5);
    },
  );

  it('keeps the Anqa reveal text AA over the gold shimmer column in every zone', () => {
    for (const { top, bottom } of Object.values(ZONE_SKY))
      for (const sky of [top, bottom]) {
        const bg = over(
          over(sky, CLOUD_LIGHT, CLOUD_ALPHA_BEHIND_CONTENT),
          OUTCOME_COLOR.legend,
          SHIMMER_ALPHA,
        );
        for (const color of [INK, INK_SOFT, OUTCOME_COLOR.legend])
          expect(contrast(color, bg), `${color} on ${bg}`).toBeGreaterThanOrEqual(4.5);
      }
  });

  it('computes WCAG contrast', () => {
    expect(contrast('#ffffff', '#000000')).toBeCloseTo(21);
    expect(contrast('#777777', '#777777')).toBe(1);
  });
});
