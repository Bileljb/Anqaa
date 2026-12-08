import { describe, expect, it } from 'vitest';
import { addDays, dayKey, dayNumberFor, nextResetAt, tzOffsetMs } from './day';

const TZ = 'Asia/Riyadh';

describe('day boundaries (§3.5)', () => {
  it('rolls over at 21:00 UTC for Asia/Riyadh', () => {
    expect(dayKey(new Date('2026-12-07T20:59:59Z'), TZ)).toBe('2026-12-07');
    expect(dayKey(new Date('2026-12-07T21:00:00Z'), TZ)).toBe('2026-12-08');
  });

  it('computes the offset and next reset', () => {
    expect(tzOffsetMs(new Date('2026-12-07T12:00:00Z'), TZ)).toBe(3 * 3_600_000);
    expect(nextResetAt(new Date('2026-12-07T12:00:00Z'), TZ).toISOString()).toBe(
      '2026-12-07T21:00:00.000Z',
    );
    expect(nextResetAt(new Date('2026-12-07T22:00:00Z'), TZ).toISOString()).toBe(
      '2026-12-08T21:00:00.000Z',
    );
  });

  it('handles a DST zone', () => {
    // Paris switches to CEST on 2026-03-29 at 01:00 UTC.
    expect(nextResetAt(new Date('2026-03-28T12:00:00Z'), 'Europe/Paris').toISOString()).toBe(
      '2026-03-28T23:00:00.000Z',
    );
    expect(nextResetAt(new Date('2026-03-29T12:00:00Z'), 'Europe/Paris').toISOString()).toBe(
      '2026-03-29T22:00:00.000Z',
    );
  });

  it('numbers days from the epoch', () => {
    expect(dayNumberFor('2026-12-07', '2026-12-07')).toBe(1);
    expect(dayNumberFor('2027-01-06', '2026-12-07')).toBe(31);
  });

  it('adds days across month and year ends', () => {
    expect(addDays('2026-12-31', 1)).toBe('2027-01-01');
    expect(addDays('2027-03-01', -1)).toBe('2027-02-28');
    expect(addDays('2026-12-08', 13)).toBe('2026-12-21');
  });
});
