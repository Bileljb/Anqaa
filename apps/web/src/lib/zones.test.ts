import { describe, expect, it } from 'vitest';
import { buildShareText } from '@anqa/shared';
import { ar } from '@/i18n/ar';
import { shareZoneLine, zoneForAltitude, zoneForScore } from './zones';

describe('zoneForAltitude', () => {
  it.each([
    [0, 'clouds', 'السحب', 0],
    [1499, 'clouds', 'السحب', 1499 / 1500],
    [1500, 'heights', 'الأعالي', 0],
    [3499, 'heights', 'الأعالي', 1999 / 2000],
    [3500, 'stars', 'النجوم', 0],
    [5499, 'stars', 'النجوم', 1999 / 2000],
    [5500, 'throne', 'عرش العنقاء', 0],
    [7000, 'throne', 'عرش العنقاء', 1],
  ] as const)('%i m → %s «%s»', (m, id, name, progress) => {
    const z = zoneForAltitude(m);
    expect(z.id).toBe(id);
    expect(z.name).toBe(name);
    expect(z.progress).toBeCloseTo(progress, 10);
  });
});

describe('share zone line', () => {
  it('words the highest zone and altitude', () => {
    expect(shareZoneLine(70)).toBe('السحب · 700م');
    expect(shareZoneLine(450)).toBe('النجوم · 4500م');
    expect(shareZoneLine(700)).toBe('عرش العنقاء · 7000م');
    expect(zoneForScore(150)).toMatchObject({ id: 'heights', meters: 1500 });
  });

  it('builds share text with clean Arabic bidi and no stray characters', () => {
    const text = buildShareText({
      title: ar.brand,
      dayNumber: 11,
      score: 560,
      outcomes: ['legend', 'gem', 'rare', 'familiar', 'common', 'timeout', 'legend'],
      zoneLine: shareZoneLine(560),
    });
    const lines = text.split('\n');
    expect(lines[2]).toBe('\u200Fعرش العنقاء · 5600م');
    for (const line of lines.filter(Boolean)) {
      // Exactly one bidi mark, the leading RLM; no LRM, embeddings, overrides or isolates.
      expect(line.startsWith('\u200F')).toBe(true);
      expect(line.slice(1)).not.toMatch(/[\u200E\u200F\u061C\u202A-\u202E\u2066-\u2069]/);
      // No tatweel, zero-width characters, or stray/double spaces.
      expect(line).not.toMatch(/[\u0640\u200B-\u200D\uFEFF]/);
      expect(line).not.toMatch(/ {2}|^\u200F | $/);
    }
  });
});
