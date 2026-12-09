'use client';

import { shareIntentUrls, withShareLink } from '@anqa/shared';
import { useEffect, useState } from 'react';
import { ar } from '@/i18n/ar';
import { track } from '@/lib/analytics';

/** PUBLIC_BASE_URL when set; otherwise whatever origin the player is on (e.g. the tunnel URL). */
function siteUrl(): string {
  const base = process.env.NEXT_PUBLIC_BASE_URL || window.location.origin;
  return base.endsWith('/') ? base : `${base}/`;
}

const BTN =
  'flex items-center justify-center rounded-2xl px-4 py-3 font-bold transition focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-dawn';

export function ShareButtons({ text }: { text: string }) {
  const [url, setUrl] = useState<string | null>(null);
  const [canNativeShare, setCanNativeShare] = useState(false);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    setUrl(siteUrl());
    setCanNativeShare(typeof navigator.share === 'function');
  }, []);

  if (!url) return null;
  const links = shareIntentUrls(text, url);
  const full = withShareLink(text, url);

  const clicked = (channel: string) => track({ name: 'share_click', data: { channel } });

  async function nativeShare() {
    clicked('native');
    try {
      await navigator.share({ text: full });
    } catch {
      // Dismissed by the player; nothing to do.
    }
  }

  async function copy() {
    clicked('copy');
    try {
      await navigator.clipboard.writeText(full);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      setCopied(false);
    }
  }

  return (
    <section className="flex flex-col gap-3">
      <h2 className="text-center text-lg font-bold">{ar.share.title}</h2>
      <a
        href={links.whatsapp}
        onClick={() => clicked('whatsapp')}
        target="_blank"
        rel="noopener noreferrer"
        className={`${BTN} bg-[#25d366] text-night hover:brightness-110`}
      >
        {ar.share.whatsapp}
      </a>
      <div className="grid grid-cols-2 gap-3">
        <a
          href={links.telegram}
          onClick={() => clicked('telegram')}
          target="_blank"
          rel="noopener noreferrer"
          className={`${BTN} bg-white/10 hover:bg-white/20`}
        >
          {ar.share.telegram}
        </a>
        <a
          href={links.x}
          onClick={() => clicked('x')}
          target="_blank"
          rel="noopener noreferrer"
          className={`${BTN} bg-white/10 hover:bg-white/20`}
        >
          {ar.share.x}
        </a>
        {canNativeShare && (
          <button
            type="button"
            onClick={nativeShare}
            className={`${BTN} bg-white/10 hover:bg-white/20`}
          >
            {ar.share.more}
          </button>
        )}
        <button
          type="button"
          onClick={copy}
          className={`${BTN} bg-white/10 hover:bg-white/20 ${canNativeShare ? '' : 'col-span-2'}`}
        >
          <span aria-live="polite">{copied ? ar.share.copied : ar.share.copy}</span>
        </button>
      </div>
    </section>
  );
}
