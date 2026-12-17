import { Redis } from 'ioredis';
import { createApp } from './app';
import { checkConfig, loadConfig } from './config';
import { createDb } from './db/client';
import { PrismaPartySource } from './db/party-source';
import { PrismaStore } from './db/prisma-store';
import { RedisCounters } from './db/redis-counters';
import { loadEnvFiles } from './env';
import { flushMonitoring, initMonitoring, reportError } from './lib/monitoring';
import { MemoryRateLimiter } from './lib/rate-limit';
import { noHumanCheck, turnstileCheck } from './lib/turnstile';
import { MemoryCounters } from './services/counters';
import { GameService } from './services/game';
import { DEFAULT_PARTY_LIMITS, PartyService } from './services/party';
import { RejectLog } from './services/reject-log';

loadEnvFiles();

const config = loadConfig();
// Throws (refusing to start) on unsafe production settings.
for (const warning of checkConfig(config)) console.warn(`WARNING: ${warning}`);
if (initMonitoring(config.sentryDsn, process.env.NODE_ENV ?? 'development'))
  console.log('error reporting: Sentry');
const db = createDb();
const store = new PrismaStore(db);
const counters = config.redisUrl
  ? new RedisCounters(new Redis(config.redisUrl, { maxRetriesPerRequest: 2 }), store)
  : new MemoryCounters();
if (counters instanceof RedisCounters) counters.start();

const rejects = new RejectLog(store);
rejects.start();

const app = createApp(new GameService(config, { store, counters, rejects }), {
  humanCheck: config.turnstileSecret ? turnstileCheck(config.turnstileSecret) : noHumanCheck,
  limiter: new MemoryRateLimiter(Date.now, undefined, config.rateLimitExemptIps),
  trustProxy: config.trustProxy,
  onUnexpectedError: reportError,
  // Rooms live in this process: run a single API instance while party rooms are on (§9.2).
  party: new PartyService(
    { ...config, ...DEFAULT_PARTY_LIMITS },
    new PrismaPartySource(db, config.dayTz),
  ),
});
const server = app.listen(config.port, () => {
  console.log(`anqa api listening on :${config.port} (DAY_TZ=${config.dayTz})`);
});

// Flush counts still in Redis, buffered rejects and error reports before exiting (§8.6).
for (const signal of ['SIGINT', 'SIGTERM'] as const)
  process.once(signal, () => {
    server.close();
    const done = Promise.all([
      counters instanceof RedisCounters ? counters.stop() : undefined,
      rejects.stop(),
      flushMonitoring(),
    ]);
    done
      .catch((err: unknown) => console.error('final flush failed', err))
      .finally(() => process.exit(0));
  });
