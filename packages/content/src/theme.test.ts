import { describe, expect, it } from 'vitest';
import { HORIZON_GLOW, INK, OUTCOME_COLOR, SKY_STOPS, contrast } from './theme';

const SKY = [...SKY_STOPS.flatMap((s) => [s.top, s.bottom]), HORIZON_GLOW];

describe('theme', () => {
  it('keeps every tier accent and the ink AA-readable on every sky color', () => {
    for (const [outcome, color] of [...Object.entries(OUTCOME_COLOR), ['ink', INK]]) {
      for (const sky of SKY) {
        expect(contrast(color!, sky), `${outcome} on ${sky}`).toBeGreaterThanOrEqual(4.5);
      }
    }
  });

  it('computes WCAG contrast', () => {
    expect(contrast('#ffffff', '#000000')).toBeCloseTo(21);
    expect(contrast('#777777', '#777777')).toBe(1);
  });
});
