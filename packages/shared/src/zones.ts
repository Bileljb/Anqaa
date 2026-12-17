/** Sky zones by altitude (PROJECT_SPEC §9.1). Names live in the web app's i18n. */
import { MAX_ALTITUDE } from './tiers.config';

export const ZONE_IDS = ['clouds', 'heights', 'stars', 'throne'] as const;
export type ZoneId = (typeof ZONE_IDS)[number];

/** Lowest altitude (m) of each zone; the last one runs to MAX_ALTITUDE. */
export const ZONE_FLOORS: Readonly<Record<ZoneId, number>> = {
  clouds: 0,
  heights: 1500,
  stars: 3500,
  throne: 5500,
};

/** Metres on each side of a zone border over which the scene blends one zone into the next. */
export const ZONE_BLEND_M = 250;

export interface ZoneSpan {
  id: ZoneId;
  index: number;
  /** First metre of the zone. */
  from: number;
  /** First metre of the next zone (MAX_ALTITUDE for the last). */
  to: number;
  /** 0 at `from`, approaching 1 at `to` (exactly 1 at MAX_ALTITUDE). */
  progress: number;
}

const clampAltitude = (m: number) => Math.min(Math.max(m, 0), MAX_ALTITUDE);

export function zoneAt(meters: number): ZoneSpan {
  const m = clampAltitude(meters);
  let index = 0;
  while (index < ZONE_IDS.length - 1 && m >= ZONE_FLOORS[ZONE_IDS[index + 1]!]) index++;
  const id = ZONE_IDS[index]!;
  const from = ZONE_FLOORS[id];
  const next = ZONE_IDS[index + 1];
  const to = next ? ZONE_FLOORS[next] : MAX_ALTITUDE;
  return { id, index, from, to, progress: (m - from) / (to - from) };
}

/**
 * How much each zone's look applies at an altitude: 1 inside a zone, a linear blend over
 * ZONE_BLEND_M either side of each border, so palettes and densities never cut. Sums to 1.
 */
export function zoneWeights(meters: number): Record<ZoneId, number> {
  const m = clampAltitude(meters);
  const w: Record<ZoneId, number> = { clouds: 0, heights: 0, stars: 0, throne: 0 };
  const { index } = zoneAt(m);
  const id = ZONE_IDS[index]!;
  w[id] = 1;
  // Near the floor: share with the zone below. Near the ceiling: share with the zone above.
  const below = ZONE_IDS[index - 1];
  const above = ZONE_IDS[index + 1];
  const floor = ZONE_FLOORS[id];
  if (below && m < floor + ZONE_BLEND_M) {
    const t = (m - (floor - ZONE_BLEND_M)) / (2 * ZONE_BLEND_M);
    w[below] = 1 - t;
    w[id] = t;
  } else if (above && m >= ZONE_FLOORS[above] - ZONE_BLEND_M) {
    const t = (m - (ZONE_FLOORS[above] - ZONE_BLEND_M)) / (2 * ZONE_BLEND_M);
    w[id] = 1 - t;
    w[above] = t;
  }
  return w;
}

/** The highest zone entered when climbing from `before` to `after` metres, or null. */
export function zoneCrossed(before: number, after: number): ZoneId | null {
  const from = zoneAt(before);
  const to = zoneAt(after);
  return to.index > from.index ? to.id : null;
}
