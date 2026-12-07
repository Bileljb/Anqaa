'use client';

import { TIER_EMOJI, TIMEOUT_EMOJI, type TierId } from '@anqa/shared';
import { useEffect, useRef } from 'react';
import { fmt, ar } from '@/i18n/ar';
import { OUTCOME_TEXT } from './tier-style';

export type RevealResult = { tier: TierId; display: string; points: number } | 'timeout';

interface Props {
  result: RevealResult;
  isLast: boolean;
  onNext: () => void;
}

export function TierReveal({ result, isLast, onNext }: Props) {
  const nextRef = useRef<HTMLButtonElement>(null);
  useEffect(() => nextRef.current?.focus(), []);

  const timeout = result === 'timeout';
  const emoji = timeout ? TIMEOUT_EMOJI : TIER_EMOJI[result.tier];
  const title = timeout ? ar.play.timeout : ar.tiers[result.tier].name;
  const flavor = timeout ? ar.play.timeoutFlavor : ar.tiers[result.tier].flavor;
  const legend = !timeout && result.tier === 'legend';

  return (
    <div
      className="flex flex-1 flex-col items-center justify-center gap-6 text-center"
      aria-live="polite"
    >
      <span
        aria-hidden
        className={`text-8xl ${legend ? 'motion-safe:animate-blaze' : 'motion-safe:animate-rise'}`}
      >
        {emoji}
      </span>
      {!timeout && (
        <p className="text-2xl font-bold" dir="auto">
          {result.display}
        </p>
      )}
      <div className="flex flex-col items-center gap-1">
        <p className={`text-3xl font-extrabold ${OUTCOME_TEXT[timeout ? 'timeout' : result.tier]}`}>
          {title}
        </p>
        {!timeout && (
          <p className="text-xl font-bold text-dawn tabular-nums">
            {fmt(ar.play.points, { points: result.points })}
          </p>
        )}
        <p className="mt-2 text-ink-soft">{flavor}</p>
      </div>
      <button
        ref={nextRef}
        type="button"
        onClick={onNext}
        className="mt-4 w-full rounded-2xl bg-white/10 px-6 py-4 text-lg font-bold transition hover:bg-white/20 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-dawn"
      >
        {isLast ? ar.play.seeResults : ar.play.next}
      </button>
    </div>
  );
}
