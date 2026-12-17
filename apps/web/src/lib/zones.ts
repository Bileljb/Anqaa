import { METERS_PER_POINT, zoneAt, type ZoneSpan } from '@anqa/shared';
import { ar, fmt } from '@/i18n/ar';

export interface Zone extends ZoneSpan {
  /** Arabic zone name (§9.1). */
  name: string;
}

/** The sky zone at an altitude: stable id, Arabic name, and progress (0–1) inside it. */
export function zoneForAltitude(meters: number): Zone {
  const span = zoneAt(meters);
  return { ...span, name: ar.zones[span.id] };
}

/** The zone a final score reaches (the bird only climbs, so it is also the highest). */
export function zoneForScore(score: number): Zone & { meters: number } {
  const meters = score * METERS_PER_POINT;
  return { ...zoneForAltitude(meters), meters };
}

/** Share-text line with the highest zone and altitude, e.g. «النجوم · 4500م». */
export function shareZoneLine(score: number): string {
  const { name, meters } = zoneForScore(score);
  return fmt(ar.results.shareZone, { zone: name, meters });
}
