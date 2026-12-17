import type { SeedPrompt } from '@anqa/content';
import { dayFromSeeds } from './memory-store';
import type { PartyPrompt, PartyPromptSource } from './party';

/** Party prompts from seed data, with no counts (tests, the e2e server). */
export class MemoryPartySource implements PartyPromptSource {
  private readonly prompts: Map<string, PartyPrompt>;

  constructor(seeds: readonly SeedPrompt[]) {
    const day = dayFromSeeds('2026-01-01', '2026-01-01', seeds);
    this.prompts = new Map(
      day.prompts.map((p) => [p.promptId, { ...p, counts: new Map<string, number>(), total: 0 }]),
    );
  }

  async partyPromptIds(): Promise<string[]> {
    return [...this.prompts.keys()];
  }

  async loadPartyPrompts(ids: string[]): Promise<PartyPrompt[]> {
    return ids.flatMap((id) => {
      const p = this.prompts.get(id);
      return p ? [p] : [];
    });
  }
}
