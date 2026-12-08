/**
 * Signed score receipts (PROJECT_SPEC §7, §8.7): `base64url(json).base64url(HMAC-SHA256)`.
 * Nothing personal goes in: the player id is the anonymous device id.
 */
import { createHmac, timingSafeEqual } from 'node:crypto';

export interface ReceiptPayload {
  v: 1;
  /** "daily" for now; archive/pack/party later. */
  scope: string;
  dayNumber: number;
  /** Prompt position for a per-answer receipt; 0 for the whole run. */
  round: number;
  playerId: string;
  runId: string;
  score: number;
  /** Unix seconds. */
  issuedAt: number;
}

function mac(body: string, secret: string): Buffer {
  return createHmac('sha256', secret).update(body).digest();
}

export function signReceipt(payload: ReceiptPayload, secret: string): string {
  const body = Buffer.from(JSON.stringify(payload)).toString('base64url');
  return `${body}.${mac(body, secret).toString('base64url')}`;
}

/** The payload if `receipt` was signed with `secret`, else null. */
export function verifyReceipt(receipt: string, secret: string): ReceiptPayload | null {
  const [body, sig, extra] = receipt.split('.');
  if (!body || !sig || extra !== undefined) return null;
  const given = Buffer.from(sig, 'base64url');
  const expected = mac(body, secret);
  if (given.length !== expected.length || !timingSafeEqual(given, expected)) return null;
  try {
    const payload = JSON.parse(Buffer.from(body, 'base64url').toString('utf8')) as ReceiptPayload;
    return payload.v === 1 ? payload : null;
  } catch {
    return null;
  }
}
