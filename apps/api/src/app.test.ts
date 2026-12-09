import { V0_PROMPTS } from '@anqa/content';
import { PLAYER_ID_HEADER } from '@anqa/shared';
import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { createApp } from './app';
import { MemoryRateLimiter } from './lib/rate-limit';
import { todayMaxAge } from './routes/api';
import { checkConfig, loadConfig } from './config';
import { GameService } from './services/game';
import { MemoryCounters } from './services/counters';
import { dayFromSeeds, MemoryStore } from './services/memory-store';

const config = loadConfig({});
checkConfig(config, {});
const store = new MemoryStore((date) => dayFromSeeds(date, config.epochDay, V0_PROMPTS));
// Two seconds per call keeps answers above the 400 ms human-cadence floor (§8.7).
let now = Date.now();
const app = createApp(
  new GameService(config, { store, counters: new MemoryCounters() }, () => (now += 2000)),
);
const PLAYER = '0b6f3c2e-5f0a-4d43-9a43-1f2d1c1e9f10';

describe('HTTP API', () => {
  it('serves /api/today with a cache header', async () => {
    const res = await request(app).get('/api/today').expect(200);
    expect(res.headers['cache-control']).toMatch(/^public, max-age=\d+, s-maxage=\d+$/);
    expect(res.body.prompts).toHaveLength(7);
  });

  it('requires a player id', async () => {
    await request(app).post('/api/run/start').expect(400);
  });

  it('plays a prompt end to end', async () => {
    const start = await request(app)
      .post('/api/run/start')
      .set(PLAYER_ID_HEADER, PLAYER)
      .expect(200);
    const { runId } = start.body;
    await request(app)
      .post(`/api/run/${runId}/prompt/1/show`)
      .set(PLAYER_ID_HEADER, PLAYER)
      .expect(200);
    const res = await request(app)
      .post(`/api/run/${runId}/answer`)
      .set(PLAYER_ID_HEADER, PLAYER)
      .send({ n: 1, input: 'الرياض' })
      .expect(200);
    expect(res.body).toMatchObject({ status: 'accepted', display: 'الرياض' });
  });

  it('rejects malformed bodies and unknown routes', async () => {
    const { body } = await request(app).post('/api/run/start').set(PLAYER_ID_HEADER, PLAYER);
    await request(app)
      .post(`/api/run/${body.runId}/answer`)
      .set(PLAYER_ID_HEADER, PLAYER)
      .send({ n: 'x' })
      .expect(400);
    await request(app).get('/api/nope').expect(404);
  });

  it('refuses run/start when the human check fails', async () => {
    const gated = createApp(
      new GameService(config, { store, counters: new MemoryCounters() }, () => (now += 2000)),
      { humanCheck: async (token) => token === 'ok' },
    );
    const other = '7d0e5a1c-2b3f-4c6d-8e9f-0a1b2c3d4e5f';
    await request(gated).post('/api/run/start').set(PLAYER_ID_HEADER, other).expect(403);
    await request(gated)
      .post('/api/run/start')
      .set(PLAYER_ID_HEADER, other)
      .send({ mode: 'DAILY', turnstileToken: 'ok' })
      .expect(200);
  });

  it('answers 429 with Retry-After past the start limit', async () => {
    const limited = createApp(
      new GameService(config, { store, counters: new MemoryCounters() }, () => (now += 2000)),
      { limiter: new MemoryRateLimiter() },
    );
    const statuses: number[] = [];
    for (let i = 0; i < 11; i++)
      statuses.push(
        (await request(limited).post('/api/run/start').set(PLAYER_ID_HEADER, PLAYER)).status,
      );
    expect(statuses.slice(0, 10).every((s) => s === 200)).toBe(true);
    const last = await request(limited).post('/api/run/start').set(PLAYER_ID_HEADER, PLAYER);
    expect(last.status).toBe(429);
    expect(Number(last.headers['retry-after'])).toBeGreaterThan(0);
  });
});

describe('feedback and suggestions', () => {
  const fresh = () =>
    createApp(
      new GameService(config, { store, counters: new MemoryCounters() }, () => (now += 2000)),
    );

  it('stores a 1–5 rating for today and refuses anything else', async () => {
    const before = store.feedback.length;
    await request(app)
      .post('/api/feedback')
      .set(PLAYER_ID_HEADER, PLAYER)
      .send({ rating: 4 })
      .expect(204);
    expect(store.feedback.at(-1)?.rating).toBe(4);
    // A fresh app per request so the 5-per-hour limit does not answer first.
    for (const rating of [0, 6, 2.5, '5', null])
      await request(fresh())
        .post('/api/feedback')
        .set(PLAYER_ID_HEADER, PLAYER)
        .send({ rating })
        .expect(400);
    await request(app).post('/api/feedback').send({ rating: 3 }).expect(400);
    expect(store.feedback.length).toBe(before + 1);
  });

  it('stores a cleaned suggestion and refuses empty or long text', async () => {
    await request(app)
      .post('/api/suggest')
      .set(PLAYER_ID_HEADER, PLAYER)
      .send({ text: '  اذكر   نوعًا من التمور \n' })
      .expect(204);
    expect(store.suggestions.at(-1)).toEqual({ playerId: PLAYER, text: 'اذكر نوعًا من التمور' });
    for (const text of ['  ', 'x'.repeat(201), 42])
      await request(fresh())
        .post('/api/suggest')
        .set(PLAYER_ID_HEADER, PLAYER)
        .send({ text })
        .expect(400);
  });

  it('needs the human check for suggestions', async () => {
    const gated = createApp(
      new GameService(config, { store, counters: new MemoryCounters() }, () => (now += 2000)),
      { humanCheck: async (token) => token === 'ok' },
    );
    await request(gated)
      .post('/api/suggest')
      .set(PLAYER_ID_HEADER, PLAYER)
      .send({ text: 'فكرة جيدة' })
      .expect(403);
  });
});

describe('todayMaxAge', () => {
  it('never lets a cached /today outlive the daily reset', () => {
    const reset = '2026-12-09T21:00:00.000Z';
    expect(todayMaxAge(reset, Date.parse('2026-12-09T20:00:00Z'), 60)).toBe(60);
    expect(todayMaxAge(reset, Date.parse('2026-12-09T20:59:45Z'), 60)).toBe(15);
    expect(todayMaxAge(reset, Date.parse('2026-12-09T21:00:05Z'), 60)).toBe(0);
  });
});
