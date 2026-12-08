import { describe, expect, it } from 'vitest';
import { RejectLog, type RejectCount } from './reject-log';

class Sink {
  saved: RejectCount[][] = [];
  fail = false;
  async saveRejects(rows: RejectCount[]) {
    if (this.fail) throw new Error('db down');
    this.saved.push(rows);
  }
}

describe('RejectLog', () => {
  it('aggregates per (prompt, key) and flushes in one batch', async () => {
    const sink = new Sink();
    const log = new RejectLog(sink);
    log.record('p1', 'شفشاون');
    log.record('p1', 'شفشاون');
    log.record('p2', 'شفشاون');
    expect(await log.flush()).toBe(2);
    expect(sink.saved[0]).toEqual([
      { promptId: 'p1', key: 'شفشاون', count: 2 },
      { promptId: 'p2', key: 'شفشاون', count: 1 },
    ]);
    expect(await log.flush()).toBe(0);
  });

  it('keeps counts for the next flush when writing fails', async () => {
    const sink = new Sink();
    const log = new RejectLog(sink);
    log.record('p1', 'x');
    log.record('p1', 'x');
    sink.fail = true;
    await expect(log.flush()).rejects.toThrow('db down');
    log.record('p1', 'x');
    sink.fail = false;
    await log.flush();
    expect(sink.saved[0]).toEqual([{ promptId: 'p1', key: 'x', count: 3 }]);
  });
});
