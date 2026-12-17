/**
 * API for end-to-end tests: the real HTTP app and game rules on the in-memory store, with the
 * V0 seed prompts scheduled every day. No database, Redis or Turnstile, so it runs in CI.
 * Run with `pnpm --filter @anqa/api e2e-server`; refused with NODE_ENV=production.
 */
import { V0_PROMPTS } from '@anqa/content';
import { createApp } from './app';
import { checkConfig, loadConfig } from './config';
import { MemoryRateLimiter } from './lib/rate-limit';
import { MemoryCounters } from './services/counters';
import { GameService } from './services/game';
import { dayFromSeeds, MemoryStore } from './services/memory-store';
import { DEFAULT_PARTY_LIMITS, PartyService } from './services/party';
import { MemoryPartySource } from './services/party-memory';

if (process.env.NODE_ENV === 'production') throw new Error('e2e-server is for tests only');

const config = loadConfig({ ...process.env, REDIS_URL: '', TURNSTILE_SECRET: '' });
checkConfig(config, {});
const store = new MemoryStore((date) => dayFromSeeds(date, config.epochDay, V0_PROMPTS));
const app = createApp(new GameService(config, { store, counters: new MemoryCounters() }), {
  limiter: new MemoryRateLimiter(),
  party: new PartyService(
    { ...config, ...DEFAULT_PARTY_LIMITS },
    new MemoryPartySource(V0_PROMPTS),
  ),
});
app.listen(config.port, () => console.log(`e2e api listening on :${config.port}`));
