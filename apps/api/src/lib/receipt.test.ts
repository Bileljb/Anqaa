import { describe, expect, it } from 'vitest';
import { signReceipt, verifyReceipt, type ReceiptPayload } from './receipt';

const payload: ReceiptPayload = {
  v: 1,
  scope: 'daily',
  dayNumber: 3,
  round: 0,
  playerId: 'player-one-aaaa',
  runId: 'run-1',
  score: 420,
  issuedAt: 1_765_000_000,
};

describe('receipts', () => {
  it('round-trips with the same secret', () => {
    expect(verifyReceipt(signReceipt(payload, 's1'), 's1')).toEqual(payload);
  });

  it('rejects another secret, a tampered body and junk', () => {
    const r = signReceipt(payload, 's1');
    expect(verifyReceipt(r, 's2')).toBeNull();
    const forged = Buffer.from(JSON.stringify({ ...payload, score: 999 })).toString('base64url');
    expect(verifyReceipt(`${forged}.${r.split('.')[1]}`, 's1')).toBeNull();
    expect(verifyReceipt('nope', 's1')).toBeNull();
    expect(verifyReceipt(`${r}.x`, 's1')).toBeNull();
  });
});
