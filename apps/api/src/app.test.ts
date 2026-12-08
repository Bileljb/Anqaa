import { V0_PROMPTS } from '@anqa/content';
import { PLAYER_ID_HEADER } from '@anqa/shared';
import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { createApp } from './app';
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
    expect(res.headers['cache-control']).toBe('public, max-age=30');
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
});
