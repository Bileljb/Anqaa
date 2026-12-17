/**
 * Party prompts from Postgres (§9.2). Only prompts the daily game already used, so a party
 * never spoils today's or a future daily set; approved prompts top the pool up while fewer
 * than PARTY_ROUNDS have been used. Counts are the all-time daily counts, read only.
 */
import { dayKey, PARTY_ROUNDS } from '@anqa/shared';
import type { PartyPrompt, PartyPromptSource } from '../services/party';
import type { Db } from './client';

export class PrismaPartySource implements PartyPromptSource {
  constructor(
    private readonly db: Db,
    private readonly dayTz: string,
    private readonly now: () => number = Date.now,
  ) {}

  async partyPromptIds(): Promise<string[]> {
    const today = dayKey(new Date(this.now()), this.dayTz);
    const upcoming = await this.db.dailySetPrompt.findMany({
      where: { dailySet: { date: { gte: today } } },
      select: { promptId: true },
    });
    const notIn = upcoming.map((u) => u.promptId);
    const playable = { answers: { some: { validity: 'VALID' as const } }, id: { notIn } };
    const used = await this.db.prompt.findMany({
      where: { ...playable, status: 'USED' },
      select: { id: true },
    });
    if (used.length >= PARTY_ROUNDS) return used.map((p) => p.id);
    const approved = await this.db.prompt.findMany({
      where: { ...playable, status: 'APPROVED' },
      select: { id: true },
    });
    return [...used, ...approved].map((p) => p.id);
  }

  async loadPartyPrompts(ids: string[]): Promise<PartyPrompt[]> {
    if (ids.length === 0) return [];
    const prompts = await this.db.prompt.findMany({
      where: { id: { in: ids } },
      select: {
        id: true,
        textAr: true,
        letterRule: true,
        answers: {
          where: { validity: 'VALID' },
          select: { id: true, display: true, matchKey: true, priorShare: true },
        },
      },
    });
    const aliases = await this.db.answerAlias.findMany({
      where: { canonical: { promptId: { in: ids }, validity: 'VALID' } },
      select: { aliasKey: true, canonicalId: true, canonical: { select: { promptId: true } } },
    });
    const invalid = await this.db.rejectedAnswer.findMany({
      where: { promptId: { in: ids }, verdict: 'INVALID' },
      select: { promptId: true, key: true },
    });
    const answerIds = prompts.flatMap((p) => p.answers.map((a) => a.id));
    const sums = await this.db.answerCount.groupBy({
      by: ['canonicalId'],
      where: { canonicalId: { in: answerIds } },
      _sum: { count: true },
    });
    const counts = new Map(sums.map((s) => [s.canonicalId, s._sum.count ?? 0]));
    return prompts.map((p, i) => {
      const own = new Map(p.answers.map((a) => [a.id, counts.get(a.id) ?? 0]));
      return {
        position: i + 1,
        promptId: p.id,
        textAr: p.textAr,
        letterRule: p.letterRule,
        answers: p.answers.map((a) => ({
          id: a.id,
          display: a.display,
          key: a.matchKey,
          priorShare: a.priorShare ?? undefined,
        })),
        aliases: new Map(
          aliases
            .filter((a) => a.canonical.promptId === p.id)
            .map((a) => [a.aliasKey, a.canonicalId]),
        ),
        invalid: new Set(invalid.filter((r) => r.promptId === p.id).map((r) => r.key)),
        counts: own,
        total: [...own.values()].reduce((a, b) => a + b, 0),
      };
    });
  }
}
