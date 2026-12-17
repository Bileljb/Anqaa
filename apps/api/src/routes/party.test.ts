import { V0_PROMPTS } from '@anqa/content';
import { PLAYER_ID_HEADER, type PartyRoomView } from '@anqa/shared';
import request from 'supertest';
import { beforeEach, describe, expect, it } from 'vitest';
import { createApp } from '../app';
import { checkConfig, loadConfig } from '../config';
import { MemoryCounters } from '../services/counters';
import { GameService } from '../services/game';
import { dayFromSeeds, MemoryStore } from '../services/memory-store';
import { DEFAULT_PARTY_LIMITS, PartyService } from '../services/party';
import { MemoryPartySource } from '../services/party-memory';

const config = loadConfig({});
checkConfig(config, {});
const A = 'party-host-aaaa1111';
const B = 'party-guest-bbbb2222';

let app: ReturnType<typeof createApp>;
let human = true;

beforeEach(() => {
  human = true;
  const store = new MemoryStore((date) => dayFromSeeds(date, config.epochDay, V0_PROMPTS));
  app = createApp(new GameService(config, { store, counters: new MemoryCounters() }), {
    humanCheck: async () => human,
    party: new PartyService(
      { ...config, ...DEFAULT_PARTY_LIMITS },
      new MemoryPartySource(V0_PROMPTS),
    ),
  });
});

const as = (player: string) => ({ [PLAYER_ID_HEADER]: player });

describe('party routes', () => {
  it('creates, joins, polls and starts a room', async () => {
    const created = await request(app)
      .post('/api/party')
      .set(as(A))
      .send({ maxPlayers: 3, nickname: 'سارة' })
      .expect(200);
    const code = (created.body as PartyRoomView).code;
    // Codes are accepted in lower case and with a dash.
    const lower = `${code.slice(0, 3)}-${code.slice(3)}`.toLowerCase();
    await request(app)
      .post(`/api/party/${lower}/join`)
      .set(as(B))
      .send({ nickname: 'علي' })
      .expect(200);
    const polled = await request(app).get(`/api/party/${code}`).set(as(A)).expect(200);
    expect((polled.body as PartyRoomView).players).toHaveLength(2);
    const started = await request(app).post(`/api/party/${code}/start`).set(as(A)).expect(200);
    expect((started.body as PartyRoomView).status).toBe('round');
    const ans = await request(app)
      .post(`/api/party/${code}/answer`)
      .set(as(B))
      .send({ input: 'x' })
      .expect(200);
    expect(ans.body).toEqual({ status: 'invalid', reason: 'too_fast' });
    await request(app).post(`/api/party/${code}/leave`).set(as(B)).expect(204);
  });

  it('answers errors with a code the client can translate', async () => {
    await request(app).get('/api/party/ZZZZZZ').set(as(A)).expect(404, { error: 'not_found' });
    await request(app).get('/api/party/bad').set(as(A)).expect(404, { error: 'not_found' });
    const res = await request(app)
      .post('/api/party')
      .set(as(A))
      .send({ maxPlayers: 3, nickname: '1' })
      .expect(400);
    expect(res.body).toEqual({ error: 'bad_nickname' });
    const ok = await request(app)
      .post('/api/party')
      .set(as(A))
      .send({ maxPlayers: 2, nickname: 'سارة' });
    const code = (ok.body as PartyRoomView).code;
    await request(app)
      .post(`/api/party/${code}/start`)
      .set(as(A))
      .expect(409, { error: 'too_few' });
    await request(app).get(`/api/party/${code}`).set(as(B)).expect(403, { error: 'not_member' });
  });

  it('requires the human check to create a room', async () => {
    human = false;
    await request(app)
      .post('/api/party')
      .set(as(A))
      .send({ maxPlayers: 3, nickname: 'سارة' })
      .expect(403);
  });
});
