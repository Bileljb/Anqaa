// k6 load test (V1 acceptance, §15): POST /answer at 50 requests/s for 2 minutes.
//   k6 run -e BASE_URL=https://<api-origin> scripts/load/answer.js
//
// Each iteration is a new player: start a run, show prompt 1, answer it. Run it against a
// staging API, never the live game (it adds real runs and counts to today's set), with:
//   - TURNSTILE_SECRET set to Cloudflare's always-pass test secret (or unset outside production),
//     and TURNSTILE_TOKEN below matching it;
//   - RATE_LIMIT_EXEMPT_IPS set to the load machine's IP (one IP sending 50 starts/s would be
//     limited otherwise).
import http from 'k6/http';
import { check, sleep } from 'k6';
import { Trend } from 'k6/metrics';

const BASE_URL = __ENV.BASE_URL || 'http://localhost:4000';
const TOKEN = __ENV.TURNSTILE_TOKEN || 'XXXX.DUMMY.TOKEN.XXXX';
// Common answers to the V0 prompts; unknown ones are rejected (still a full /answer call).
const GUESSES = ['القاهرة', 'كشري', 'جوارب', 'سامسونج', 'شاي', 'جمل', 'محمد صلاح', 'الرياض'];

const answerDuration = new Trend('answer_duration', true);

export const options = {
  scenarios: {
    answer: {
      executor: 'constant-arrival-rate',
      rate: 50,
      timeUnit: '1s',
      duration: '2m',
      preAllocatedVUs: 100,
      maxVUs: 400,
    },
  },
  thresholds: {
    http_req_failed: ['rate<0.01'],
    // V1 target is "passes"; V2 tightens to p95 < 250 ms at 500 req/s (§11).
    answer_duration: ['p(95)<500'],
  },
};

function uuid() {
  const hex = () => Math.floor(Math.random() * 16).toString(16);
  const s = Array.from({ length: 32 }, hex).join('');
  return `${s.slice(0, 8)}-${s.slice(8, 12)}-4${s.slice(13, 16)}-a${s.slice(17, 20)}-${s.slice(20)}`;
}

export default function () {
  const headers = { 'content-type': 'application/json', 'x-player-id': uuid() };
  const start = http.post(
    `${BASE_URL}/api/run/start`,
    JSON.stringify({ mode: 'DAILY', turnstileToken: TOKEN }),
    { headers },
  );
  if (!check(start, { 'start 200': (r) => r.status === 200 })) return;
  const runId = start.json('runId');

  const show = http.post(`${BASE_URL}/api/run/${runId}/prompt/1/show`, null, { headers });
  if (!check(show, { 'show 200': (r) => r.status === 200 })) return;
  // Answers under 400 ms after show are refused as non-human (§8.7).
  sleep(0.5);

  const input = GUESSES[Math.floor(Math.random() * GUESSES.length)];
  const res = http.post(`${BASE_URL}/api/run/${runId}/answer`, JSON.stringify({ n: 1, input }), {
    headers,
  });
  answerDuration.add(res.timings.duration);
  check(res, { 'answer 200': (r) => r.status === 200 });
}
