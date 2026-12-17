'use client';

import { OUTCOME_COLOR, OUTCOME_GLOW } from '@anqa/content/theme';
import { METERS_PER_POINT, type TierId } from '@anqa/shared';
import { useEffect, useRef } from 'react';
import { fmt, plural, ar } from '@/i18n/ar';
import { Sprite } from './Sprite';

export type RevealResult =
  | {
      tier: TierId;
      display: string;
      points: number;
      /** The timer took an unedited «هل تقصد…؟» suggestion (§8.2). */
      autoConfirmed?: boolean;
    }
  | 'timeout';

interface Props {
  result: RevealResult;
  isLast: boolean;
  onNext: () => void;
}

/** Hex color with an alpha byte, for the tier glow. */
const alpha = (hex: string, a: number) =>
  `${hex}${Math.round(a * 255)
    .toString(16)
    .padStart(2, '0')}`;

/**
 * Interstitial after each answer (§9): the tier's bird, its name large in the display face and
 * glowing in the tier color, the points and how far the bird climbed, and a flavor line. The
 * Anqa tier adds a full-screen flash and a small shake (the scene adds the ember burst).
 */
export function TierReveal({ result, isLast, onNext }: Props) {
  const nextRef = useRef<HTMLButtonElement>(null);
  useEffect(() => nextRef.current?.focus(), []);

  const outcome = result === 'timeout' ? 'timeout' : result.tier;
  const color = OUTCOME_COLOR[outcome];
  const glow = OUTCOME_GLOW[outcome];
  const legend = outcome === 'legend';
  const title = result === 'timeout' ? ar.play.timeout : ar.tiers[result.tier].name;
  const flavor = result === 'timeout' ? ar.play.timeoutFlavor : ar.tiers[result.tier].flavor;
  const gain =
    result === 'timeout'
      ? ar.play.timeoutGain
      : fmt(ar.play.gain, {
          points: plural(ar.home.points, result.points),
          meters: result.points * METERS_PER_POINT,
        });

  return (
    <>
      {/* Outside the shaking element: a transformed ancestor would clip a fixed overlay. */}
      {legend && (
        <div
          aria-hidden
          className="pointer-events-none fixed inset-0 z-20 hidden motion-safe:block motion-safe:animate-flash"
          style={{
            background: `radial-gradient(circle at 50% 40%, ${alpha('#fff1a8', 0.9)}, ${alpha(color, 0.45)} 40%, transparent 75%)`,
          }}
        />
      )}
      <div
        className={`flex flex-1 flex-col items-center justify-center gap-5 text-center ${legend ? 'motion-safe:animate-shake' : ''}`}
        aria-live="polite"
      >
        <Sprite
          id={outcome}
          size={112}
          className={legend ? 'motion-safe:animate-blaze' : 'motion-safe:animate-rise'}
        />
        {result !== 'timeout' && (
          <p className="text-2xl font-bold" dir="auto">
            {result.display}
          </p>
        )}
        {result !== 'timeout' && result.autoConfirmed && (
          <p className="-mt-3 text-sm text-ink-soft">{ar.play.autoConfirmed}</p>
        )}
        <div className="flex flex-col items-center gap-2">
          <p
            className="font-display text-6xl leading-tight motion-safe:animate-rise motion-safe:[animation-delay:80ms]"
            style={{
              color,
              textShadow: glow
                ? `0 0 ${Math.round(6 + 22 * glow)}px ${alpha(color, 0.35 + 0.5 * glow)}`
                : undefined,
            }}
          >
            {title}
          </p>
          <p className="text-xl font-bold tabular-nums" style={{ color }}>
            {gain}
          </p>
          <p className="mt-1 text-ink-soft">{flavor}</p>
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
    </>
  );
}
