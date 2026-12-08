import { describe, expect, it } from 'vitest';
import { shareIntentUrls, withShareLink } from './share';

describe('withShareLink', () => {
  it('appends the link after a blank line', () => {
    expect(withShareLink('a\nb', 'https://x.test')).toBe('a\nb\n\nhttps://x.test');
  });
});

describe('shareIntentUrls', () => {
  const text = '‏عنقاء #1 🪶\n‏310';
  const url = 'https://anqa.test/';
  const urls = shareIntentUrls(text, url);

  it('puts text and link in the WhatsApp and X intents', () => {
    for (const u of [urls.whatsapp, urls.x]) {
      const param = new URL(u).searchParams.get('text');
      expect(param).toBe(withShareLink(text, url));
    }
    expect(urls.whatsapp.startsWith('https://wa.me/?text=')).toBe(true);
  });

  it('passes link and text separately to Telegram', () => {
    const params = new URL(urls.telegram).searchParams;
    expect(params.get('url')).toBe(url);
    expect(params.get('text')).toBe(text);
  });
});
