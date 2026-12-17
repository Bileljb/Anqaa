import { PARTY_SEAT_COLORS } from '@anqa/content/theme';
import type { PartyErrorCode, PartySeat } from '@anqa/shared';
import { ar } from '@/i18n/ar';
import { ApiError } from './api';

const NICK_KEY = 'anqa:party-nickname';

/** The last nickname used on this device, to prefill the forms. */
export function savedNickname(): string {
  try {
    return localStorage.getItem(NICK_KEY) ?? '';
  } catch {
    return '';
  }
}

export function saveNickname(name: string): void {
  try {
    localStorage.setItem(NICK_KEY, name);
  } catch {
    // Private mode: the form just won't be prefilled next time.
  }
}

export const seatColor = (seat: PartySeat) => PARTY_SEAT_COLORS[seat];

/** The Arabic message for a failed party request. */
export function partyErrorText(e: unknown): string {
  const code = e instanceof ApiError ? (e.message as PartyErrorCode) : undefined;
  return (code && ar.party.errors[code]) || ar.party.errors.generic;
}

export function partyErrorCode(e: unknown): PartyErrorCode | undefined {
  return e instanceof ApiError && e.message in ar.party.errors
    ? (e.message as PartyErrorCode)
    : undefined;
}
