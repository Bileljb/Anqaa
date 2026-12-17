import { MAX_ALTITUDE } from '@anqa/shared';
import { describe, expect, it } from 'vitest';
import { BIRD_RISE_S, birdY, easeOutCubic, riseAltitude } from './motion';

describe('easeOutCubic', () => {
  it('starts at 0, ends at 1, eases out and clamps', () => {
    expect(easeOutCubic(0)).toBe(0);
    expect(easeOutCubic(1)).toBe(1);
    expect(easeOutCubic(0.5)).toBeGreaterThan(0.5);
    expect(easeOutCubic(-1)).toBe(0);
    expect(easeOutCubic(3)).toBe(1);
  });
});

describe('riseAltitude', () => {
  it('moves from the old altitude to the new one over BIRD_RISE_S', () => {
    expect(riseAltitude(100, 700, 0)).toBe(100);
    const mid = riseAltitude(100, 700, BIRD_RISE_S / 2);
    expect(mid).toBeGreaterThan(400);
    expect(mid).toBeLessThan(700);
    expect(riseAltitude(100, 700, BIRD_RISE_S)).toBe(700);
    expect(riseAltitude(100, 700, BIRD_RISE_S * 5)).toBe(700);
  });
});

describe('birdY', () => {
  const h = 267; // 800 px / 3

  it('rises as the altitude grows', () => {
    const ys = [0, 600, 2000, 5000, MAX_ALTITUDE].map((m) => birdY(m, h, 10));
    for (let i = 1; i < ys.length; i++) expect(ys[i]).toBeLessThan(ys[i - 1]!);
  });

  it('keeps the sprite inside the scene, even past the top altitude', () => {
    expect(birdY(MAX_ALTITUDE * 3, h, 10)).toBe(birdY(MAX_ALTITUDE, h, 10));
    expect(birdY(-500, h, 10)).toBe(birdY(0, h, 10));
    // A scene shorter than the sprite margins clamps to the edges.
    expect(birdY(0, 12, 10)).toBe(7);
    expect(birdY(MAX_ALTITUDE, 12, 10)).toBe(5);
  });
});
