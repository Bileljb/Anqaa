import { describe, expect, it } from 'vitest';
import { scrubEvent } from './monitoring';

describe('scrubEvent', () => {
  it('drops bodies, cookies, query strings, the player id and user', () => {
    const event = scrubEvent({
      request: {
        url: '/api/run/x/answer',
        data: '{"input":"جوابي"}',
        cookies: 'a=b',
        query_string: 'q=1',
        headers: {
          'x-player-id': 'abc',
          cookie: 'a=b',
          'x-forwarded-for': '1.2.3.4',
          accept: '*/*',
        },
      },
      user: { ip_address: '1.2.3.4' },
    });
    expect(event).toEqual({ request: { url: '/api/run/x/answer', headers: { accept: '*/*' } } });
  });
});
