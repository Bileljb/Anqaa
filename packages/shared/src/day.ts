/** Daily-set boundaries in DAY_TZ (PROJECT_SPEC §3.5). */

const MS_PER_DAY = 86_400_000;

/** `YYYY-MM-DD` of `at` in time zone `tz`. */
export function dayKey(at: Date, tz: string): string {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: tz,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(at);
}

/** Offset of `tz` from UTC at instant `at`, in milliseconds (e.g. +3h for Asia/Riyadh). */
export function tzOffsetMs(at: Date, tz: string): number {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone: tz,
    hourCycle: 'h23',
    year: 'numeric',
    month: 'numeric',
    day: 'numeric',
    hour: 'numeric',
    minute: 'numeric',
    second: 'numeric',
  }).formatToParts(at);
  const get = (type: Intl.DateTimeFormatPartTypes) =>
    Number(parts.find((p) => p.type === type)?.value ?? 0);
  const asUtc = Date.UTC(
    get('year'),
    get('month') - 1,
    get('day'),
    get('hour'),
    get('minute'),
    get('second'),
  );
  return asUtc - Math.floor(at.getTime() / 1000) * 1000;
}

function keyToUtcMidnight(key: string): number {
  const [y, m, d] = key.split('-').map(Number);
  return Date.UTC(y!, m! - 1, d!);
}

/** UTC instant of the next local midnight in `tz` after `at`. */
export function nextResetAt(at: Date, tz: string): Date {
  const nextLocalMidnight = keyToUtcMidnight(dayKey(at, tz)) + MS_PER_DAY;
  // Offset at the target instant; a second pass handles a DST change between now and then.
  let guess = nextLocalMidnight - tzOffsetMs(at, tz);
  guess = nextLocalMidnight - tzOffsetMs(new Date(guess), tz);
  return new Date(guess);
}

/** 1-based day number counting from `epochKey` (day #1). */
export function dayNumberFor(key: string, epochKey: string): number {
  return Math.round((keyToUtcMidnight(key) - keyToUtcMidnight(epochKey)) / MS_PER_DAY) + 1;
}

/** Day key `n` days after `key` (negative `n` goes back). */
export function addDays(key: string, n: number): string {
  return new Date(keyToUtcMidnight(key) + n * MS_PER_DAY).toISOString().slice(0, 10);
}
