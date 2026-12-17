import { describe, expect, it } from 'vitest';
import { ar, fmt } from './ar';

// Tatweel (kashida) is a stretching glyph, not a letter; it must never sit in UI copy.
const TATWEEL = /\u0640/;

describe('tier and band labels', () => {
  it('renders the results band without a tatweel', () => {
    expect(fmt(ar.results.band, { name: ar.results.bands.rare })).toBe('طرت كصقر');
    for (const name of Object.values(ar.results.bands)) {
      expect(fmt(ar.results.band, { name })).not.toMatch(TATWEEL);
    }
  });

  it('keeps every tier name and flavor free of tatweel', () => {
    for (const { name, flavor } of Object.values(ar.tiers)) {
      expect(name).not.toMatch(TATWEEL);
      expect(flavor).not.toMatch(TATWEEL);
    }
  });
});
