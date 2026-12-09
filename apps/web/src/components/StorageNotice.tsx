'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import { ar } from '@/i18n/ar';

const KEY = 'anqa.noticeSeen';

/**
 * One-time notice about on-device storage and cookieless analytics (V1.8). Shown on the home
 * page only, never during timed play. Ads with personalised cookies will need a real consent
 * platform first (§13).
 */
export function StorageNotice() {
  const [show, setShow] = useState(false);

  useEffect(() => {
    try {
      setShow(localStorage.getItem(KEY) !== '1');
    } catch {
      setShow(false);
    }
  }, []);

  if (!show) return null;
  return (
    <div
      role="region"
      aria-label={ar.notice.label}
      className="fixed inset-x-0 bottom-0 z-40 mx-auto flex max-w-md items-center gap-3 rounded-t-2xl bg-dusk/95 p-4 text-sm shadow-2xl backdrop-blur"
    >
      <p className="flex-1 text-start">
        {ar.notice.text}{' '}
        <Link href="/privacy" className="text-dawn underline underline-offset-2">
          {ar.notice.more}
        </Link>
      </p>
      <button
        type="button"
        onClick={() => {
          try {
            localStorage.setItem(KEY, '1');
          } catch {
            // Storage blocked: the notice comes back next visit.
          }
          setShow(false);
        }}
        className="rounded-xl bg-flame px-4 py-2 font-bold text-night"
      >
        {ar.notice.ok}
      </button>
    </div>
  );
}
