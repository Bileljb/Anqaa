import { describe, expect, it } from 'vitest';
import { SPRITES } from './sprites';

describe('sprites', () => {
  it.each(Object.entries(SPRITES))('%s has well-formed frames', (_id, def) => {
    expect(def.frames.length).toBeGreaterThan(0);
    for (const frame of def.frames) {
      expect(frame).toHaveLength(def.height);
      for (const row of frame) {
        expect(row, row).toHaveLength(def.width);
        for (const ch of row) if (ch !== '.') expect(def.palette, `key ${ch}`).toHaveProperty(ch);
      }
    }
    for (const color of Object.values(def.palette)) expect(color).toMatch(/^#[0-9a-f]{6}$/);
  });
});
