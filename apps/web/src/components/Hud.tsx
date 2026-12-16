'use client';

import { OUTCOME_COLOR } from '@anqa/content/theme';
import { MAX_ALTITUDE, PROMPTS_PER_DAY } from '@anqa/shared';
import { fmt, ar } from '@/i18n/ar';
import type { RunProgress } from '@/lib/run-progress';

interface Props {
  score: number;
  altitude: number;
  outcomes: RunProgress;
  /** Position being played (1-based); its segment is highlighted. */
  current: number;
  sound: boolean;
  onSound: (on: boolean) => void;
}

/** Score and altitude in the top corners, sound toggle, and a progress bar colored by tier. */
export function Hud({ score, altitude, outcomes, current, sound, onSound }: Props) {
  return (
    <div className="flex flex-col gap-3">
      <div className="flex items-start justify-between gap-4">
        <div className="flex flex-col">
          <span className="text-xs text-ink-soft">{ar.hud.score}</span>
          <span className="text-2xl leading-tight font-extrabold tabular-nums">{score}</span>
        </div>
        <div className="flex items-start gap-3">
          <div className="flex flex-col items-end">
            <span className="text-xs text-ink-soft">{ar.hud.altitude}</span>
            <span className="text-2xl leading-tight font-extrabold text-dawn tabular-nums">
              {fmt(ar.hud.meters, { n: altitude })}
            </span>
          </div>
          <SoundToggle on={sound} onChange={onSound} />
        </div>
      </div>
      <ol
        className="flex gap-1"
        aria-label={fmt(ar.play.promptOf, { n: current, total: PROMPTS_PER_DAY })}
      >
        {outcomes.map((o, i) => {
          const pos = i + 1;
          const known = o !== null;
          return (
            <li
              key={pos}
              className={`h-2 flex-1 rounded-sm ${
                known
                  ? ''
                  : pos === current
                    ? 'bg-ink'
                    : pos < current
                      ? 'bg-white/40'
                      : 'bg-white/15'
              }`}
              style={known ? { backgroundColor: OUTCOME_COLOR[o] } : undefined}
            />
          );
        })}
      </ol>
    </div>
  );
}

function SoundToggle({ on, onChange }: { on: boolean; onChange: (on: boolean) => void }) {
  return (
    <button
      type="button"
      aria-pressed={on}
      aria-label={ar.hud.sound}
      title={on ? ar.hud.soundOn : ar.hud.soundOff}
      onClick={() => onChange(!on)}
      className="grid size-9 place-items-center rounded-lg bg-white/10 text-ink-soft transition hover:bg-white/20 hover:text-ink focus-visible:outline-2 focus-visible:outline-dawn"
    >
      <svg viewBox="0 0 8 8" width="18" height="18" shapeRendering="crispEdges" aria-hidden>
        <path fill="currentColor" d="M0 3h2V2h1V1h1v6H3V6H2V5H0z" />
        {on ? (
          <path fill="currentColor" d="M5 3h1v2H5zM6 1h1v1H6zM7 2h1v4H7zM6 6h1v1H6z" />
        ) : (
          <path fill="currentColor" d="M5 2h1v1H5zM7 2h1v1H7zM6 3h1v2H6zM5 5h1v1H5zM7 5h1v1H7z" />
        )}
      </svg>
    </button>
  );
}

/**
 * Side altitude ruler (0–7000 m) with the player's marker, on the inline-end edge beside the
 * content column. Decorative: the altitude is read out in the HUD text.
 */
export function AltitudeRuler({ altitude }: { altitude: number }) {
  const ticks = MAX_ALTITUDE / 1000;
  const at = Math.min(1, altitude / MAX_ALTITUDE) * 100;
  return (
    <div
      aria-hidden
      className="pointer-events-none fixed top-28 bottom-28 w-2 end-[max(4px,calc(50%-14rem-20px))]"
    >
      <div className="absolute inset-y-0 start-1/2 w-px bg-white/25" />
      {Array.from({ length: ticks + 1 }, (_, i) => (
        <div
          key={i}
          className={`absolute start-0 h-px bg-white/40 ${i % 7 === 0 ? 'w-2' : 'w-1.5'}`}
          style={{ bottom: `${(i / ticks) * 100}%` }}
        />
      ))}
      <div
        className="absolute -start-1 size-0 border-y-[5px] border-s-[8px] border-y-transparent border-s-dawn transition-[bottom] duration-700 ease-out motion-reduce:transition-none"
        style={{ bottom: `calc(${at}% - 5px)` }}
      />
    </div>
  );
}
