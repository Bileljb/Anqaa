/**
 * Review queue feed (PROJECT_SPEC §8.3.1): counts of rejected answers per (prompt, key), buffered
 * in memory and flushed to `RejectedAnswer` in batches, so a rejected answer costs no write.
 * Only normalized keys are kept, never raw input.
 */

export interface RejectCount {
  promptId: string;
  key: string;
  count: number;
}

export interface RejectSink {
  /** Adds the counts; new keys are stored as UNCERTAIN (source SYSTEM), verdicts are kept. */
  saveRejects(rows: RejectCount[]): Promise<void>;
}

/** Distinct keys held between flushes; beyond this, new keys wait for the next flush window. */
const MAX_BUFFERED = 10_000;

export class RejectLog {
  private buffer = new Map<string, RejectCount>();
  private timer: NodeJS.Timeout | undefined;

  constructor(private readonly sink: RejectSink) {}

  record(promptId: string, key: string): void {
    const id = `${promptId}\u0000${key}`;
    const row = this.buffer.get(id);
    if (row) row.count++;
    else if (this.buffer.size < MAX_BUFFERED) this.buffer.set(id, { promptId, key, count: 1 });
  }

  /** Writes buffered counts; on failure they are merged back for the next flush. */
  async flush(): Promise<number> {
    if (this.buffer.size === 0) return 0;
    const rows = [...this.buffer.values()];
    this.buffer = new Map();
    try {
      await this.sink.saveRejects(rows);
    } catch (err) {
      for (const r of rows) for (let i = 0; i < r.count; i++) this.record(r.promptId, r.key);
      throw err;
    }
    return rows.length;
  }

  start(intervalMs = 60_000): void {
    this.timer = setInterval(() => {
      this.flush().catch((err: unknown) => console.error('reject log flush failed', err));
    }, intervalMs);
    this.timer.unref();
  }

  async stop(): Promise<void> {
    clearInterval(this.timer);
    await this.flush();
  }
}
