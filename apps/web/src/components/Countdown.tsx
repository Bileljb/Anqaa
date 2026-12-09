'use client';

import { useEffect, useState } from 'react';
import { ar } from '@/i18n/ar';

const pad = (n: number) => String(n).padStart(2, '0');

function remaining(target: number): number {
  return Math.max(0, Math.ceil((target - Date.now()) / 1000));
}

/** Time left until the next daily set (`resetsAt` from the server), then a link to play it. */
export function Countdown({ resetsAt }: { resetsAt: string }) {
  const target = Date.parse(resetsAt);
  const [left, setLeft] = useState<number | null>(null);

  useEffect(() => {
    setLeft(remaining(target));
    const id = setInterval(() => {
      const s = remaining(target);
      setLeft(s);
      if (s === 0) clearInterval(id);
    }, 1000);
    return () => clearInterval(id);
  }, [target]);

  if (left === null) return null;

  if (left === 0) {
    return (
      <a
        href="/play"
        className="w-full rounded-2xl bg-flame px-6 py-4 text-xl font-bold text-night transition hover:bg-dawn"
      >
        {ar.countdown.ready}
      </a>
    );
  }

  const h = Math.floor(left / 3600);
  const m = Math.floor((left % 3600) / 60);
  const s = left % 60;
  return (
    <div className="flex flex-col items-center gap-1">
      <p className="text-ink-soft">{ar.countdown.next}</p>
      <p
        className="text-4xl font-extrabold tabular-nums text-dawn"
        dir="ltr"
        role="timer"
        aria-live="off"
      >
        {pad(h)}:{pad(m)}:{pad(s)}
      </p>
    </div>
  );
}
