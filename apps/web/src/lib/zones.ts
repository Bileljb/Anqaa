import { zoneAt, type ZoneSpan } from '@anqa/shared';
import { ar } from '@/i18n/ar';

export interface Zone extends ZoneSpan {
  /** Arabic zone name (§9.1). */
  name: string;
}

/** The sky zone at an altitude: stable id, Arabic name, and progress (0–1) inside it. */
export function zoneForAltitude(meters: number): Zone {
  const span = zoneAt(meters);
  return { ...span, name: ar.zones[span.id] };
}
