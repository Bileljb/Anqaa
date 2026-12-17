import { describe, expect, it } from 'vitest';
import { binFor, histogram, percentileBetterThan, pointsFor, totalScore } from './scoring';
import { buildShareText } from './share';

describe('scoring', () => {
  it('scores timeouts as 0', () => {
    expect(pointsFor('timeout')).toBe(0);
    expect(totalScore(['rare', 'common', 'timeout', 'legend'])).toBe(170);
  });

  it('bins scores into 20 buckets over 0–700', () => {
    expect(binFor(0)).toBe(0);
    expect(binFor(34)).toBe(0);
    expect(binFor(35)).toBe(1);
    expect(binFor(700)).toBe(19);
    expect(binFor(9999)).toBe(19);
    const h = histogram([0, 10, 700, 350]);
    expect(h).toHaveLength(20);
    expect(h[0]).toBe(2);
    expect(h[10]).toBe(1);
    expect(h[19]).toBe(1);
  });

  it('computes "better than X%" against other players only', () => {
    expect(percentileBetterThan(300, [300])).toBe(100);
    expect(percentileBetterThan(300, [100, 200, 300, 400, 500])).toBe(50);
    expect(percentileBetterThan(100, [100, 100, 100])).toBe(0);
  });
});

describe('buildShareText', () => {
  it('renders the spoiler-free string with RLM marks', () => {
    const text = buildShareText({
      title: 'عنقاء',
      dayNumber: 145,
      score: 310,
      outcomes: ['rare', 'common', 'rare', 'rare', 'familiar', 'timeout', 'gem'],
    });
    const lines = text.split('\n');
    expect(lines).toHaveLength(4);
    expect(lines.every((l) => l === '' || l.startsWith('\u200F'))).toBe(true);
    expect(lines[0]).toBe('\u200Fعنقاء #145 🪶');
    expect(lines[1]).toBe('\u200F310');
    expect(lines[3]).toBe('\u200F🦅🕊️🦅🦅🐦⬛🦚');
  });

  it('adds the zone line after the score, RLM-led like the others', () => {
    const text = buildShareText({
      title: 'عنقاء',
      dayNumber: 145,
      score: 450,
      outcomes: ['gem'],
      zoneLine: 'النجوم · 4500م',
    });
    expect(text.split('\n')).toEqual([
      '\u200Fعنقاء #145 🪶',
      '\u200F450',
      '\u200Fالنجوم · 4500م',
      '',
      '\u200F🦚',
    ]);
  });
});
