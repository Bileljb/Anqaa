import { describe, expect, it, vi } from 'vitest';
import { turnstileCheck } from './turnstile';

const reply = (status: number, body: unknown) =>
  vi.fn(async () => new Response(JSON.stringify(body), { status })) as unknown as typeof fetch;

describe('turnstileCheck', () => {
  it('fails without a token and never calls Cloudflare', async () => {
    const f = reply(200, { success: true });
    expect(await turnstileCheck('s', f)(undefined, '1.2.3.4')).toBe(false);
    expect(await turnstileCheck('s', f)('', undefined)).toBe(false);
    expect(f).not.toHaveBeenCalled();
  });

  it('passes the secret, token and IP and follows success', async () => {
    const f = reply(200, { success: true });
    expect(await turnstileCheck('secret', f)('tok', '1.2.3.4')).toBe(true);
    const body = (vi.mocked(f).mock.calls[0]![1] as RequestInit).body as URLSearchParams;
    expect(Object.fromEntries(body)).toEqual({
      secret: 'secret',
      response: 'tok',
      remoteip: '1.2.3.4',
    });
    expect(await turnstileCheck('s', reply(200, { success: false }))('tok', undefined)).toBe(false);
  });

  it('lets the start through when Cloudflare is down', async () => {
    const down = vi.fn(async () => {
      throw new TypeError('fetch failed');
    }) as unknown as typeof fetch;
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    expect(await turnstileCheck('s', down)('tok', undefined)).toBe(true);
    expect(await turnstileCheck('s', reply(503, {}))('tok', undefined)).toBe(true);
    warn.mockRestore();
  });
});
