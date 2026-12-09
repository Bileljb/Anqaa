import type { SeedAnswer } from './types';

/** Compact seed answer: display form, estimated share (§8.4), then other spellings. */
export function a(display: string, prior: number, ...aliases: string[]): SeedAnswer {
  return aliases.length > 0 ? { display, prior, aliases } : { display, prior };
}
