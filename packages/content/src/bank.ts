import type { SeedPrompt } from './types';
import { V0_PROMPTS } from './v0-prompts';
import { V1_EASY } from './v1-easy';
import { V1_HARD } from './v1-hard';
import { V1_MEDIUM } from './v1-medium';

/**
 * Every prompt the seed loads (§10). New prompts land as DRAFT; only `admin prompts approve`
 * (behind the §10.3 gate) makes them schedulable.
 */
export const PROMPT_BANK: SeedPrompt[] = [...V0_PROMPTS, ...V1_EASY, ...V1_MEDIUM, ...V1_HARD];
