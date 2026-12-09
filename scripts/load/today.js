// k6 load test (V1 acceptance, §15): GET /api/today at 100 requests/s for 1 minute.
//   k6 run -e BASE_URL=https://<web-origin> scripts/load/today.js
// Hit the public web origin so the CDN cache (s-maxage) is part of the test.
import http from 'k6/http';
import { check } from 'k6';

const BASE_URL = __ENV.BASE_URL || 'http://localhost:3000';

export const options = {
  scenarios: {
    today: {
      executor: 'constant-arrival-rate',
      rate: 100,
      timeUnit: '1s',
      duration: '1m',
      preAllocatedVUs: 50,
      maxVUs: 200,
    },
  },
  thresholds: {
    http_req_failed: ['rate<0.01'],
    http_req_duration: ['p(95)<300'],
  },
};

export default function () {
  const res = http.get(`${BASE_URL}/api/today`);
  check(res, {
    'status 200': (r) => r.status === 200,
    'has 7 prompts': (r) => r.json('prompts.length') === 7,
  });
}
