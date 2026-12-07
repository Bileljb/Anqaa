'use client';

import { useEffect, useRef, useState } from 'react';
import { fmt, ar } from '@/i18n/ar';

const RADIUS = 26;
const CIRCUMFERENCE = 2 * Math.PI * RADIUS;
/** Seconds-left values announced to screen readers (not every second, §9). */
const ANNOUNCE_AT = new Set([10, 5]);

interface Props {
  /** Deadline in client clock milliseconds. */
  deadlineMs: number;
  totalMs: number;
  onExpire: () => void;
}

export function Timer({ deadlineMs, totalMs, onExpire }: Props) {
  const [remainingMs, setRemainingMs] = useState(() => Math.max(0, deadlineMs - Date.now()));
  const [announcement, setAnnouncement] = useState('');
  const expired = useRef(false);
  const onExpireRef = useRef(onExpire);
  useEffect(() => {
    onExpireRef.current = onExpire;
  });

  useEffect(() => {
    expired.current = false;
    let lastAnnounced = -1;
    const tick = () => {
      const left = Math.max(0, deadlineMs - Date.now());
      setRemainingMs(left);
      const seconds = Math.ceil(left / 1000);
      if (ANNOUNCE_AT.has(seconds) && seconds !== lastAnnounced) {
        lastAnnounced = seconds;
        setAnnouncement(fmt(ar.play.secondsLeft, { seconds }));
      }
      if (left === 0 && !expired.current) {
        expired.current = true;
        onExpireRef.current();
      }
    };
    tick();
    const id = window.setInterval(tick, 200);
    return () => window.clearInterval(id);
  }, [deadlineMs]);

  const seconds = Math.ceil(remainingMs / 1000);
  const fraction = Math.min(1, remainingMs / totalMs);
  const urgent = seconds <= 5;

  return (
    <div className="relative size-16 shrink-0">
      <svg viewBox="0 0 64 64" className="size-16 -rotate-90" aria-hidden>
        <circle
          cx="32"
          cy="32"
          r={RADIUS}
          fill="none"
          strokeWidth="5"
          className="stroke-white/10"
        />
        <circle
          cx="32"
          cy="32"
          r={RADIUS}
          fill="none"
          strokeWidth="5"
          strokeLinecap="round"
          strokeDasharray={CIRCUMFERENCE}
          strokeDashoffset={CIRCUMFERENCE * (1 - fraction)}
          className={`transition-[stroke-dashoffset] duration-200 ease-linear ${urgent ? 'stroke-flame' : 'stroke-dawn'}`}
        />
      </svg>
      <span
        className={`absolute inset-0 flex items-center justify-center text-xl font-bold tabular-nums ${urgent ? 'text-flame' : ''}`}
        aria-hidden
      >
        {seconds}
      </span>
      <span className="sr-only" role="timer" aria-live="polite">
        {announcement}
      </span>
    </div>
  );
}
