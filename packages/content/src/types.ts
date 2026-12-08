export interface SeedAnswer {
  /** Display form shown to players. */
  display: string;
  /** Estimated share of all answers (cold-start prior, §8.4). */
  prior: number;
  /** Other spellings (Arabic, Latin, dialect) merged into this answer. */
  aliases?: string[];
}

export interface SeedPrompt {
  slug: string;
  /** Where VALID answers come from (§8.3.1); mirrors the Prisma `ValiditySource` enum. */
  validitySource: 'CLOSED_LIST' | 'ENTITY' | 'OPEN';
  textAr: string;
  category: string;
  difficulty: 1 | 2 | 3;
  /** Answers must start with this letter (after folding). */
  letterRule?: string;
  answers: SeedAnswer[];
}
