'use client';

import { OUTCOME_COLOR } from '@anqa/content/theme';
import { MAX_ALTITUDE, PROMPTS_PER_DAY, ZONE_FLOORS, ZONE_IDS, zoneAt } from '@anqa/shared';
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
 * Side altitude ruler (0–7000 m) on the inline-end edge beside the content column: one segment
 * per sky zone (§9.1) with its name, ticks every 1000 m and the player's marker. Decorative:
 * the altitude is read out in the HUD text.
 */
/** Another player's marker on the ruler (party rooms, §9.2). */
export interface RulerMarker {
  id: string;
  altitude: number;
  color: string;
}

export function AltitudeRuler({
  altitude,
  others = [],
}: {
  altitude: number;
  others?: readonly RulerMarker[];
}) {
  const ticks = MAX_ALTITUDE / 1000;
  const at = Math.min(1, altitude / MAX_ALTITUDE) * 100;
  const current = zoneAt(altitude).id;
  return (
    <div
      aria-hidden
      className="pointer-events-none fixed top-28 bottom-28 w-2 end-[max(4px,calc(50%-14rem-20px))]"
    >
      {ZONE_IDS.map((id) => {
        const { from, to } = zoneAt(ZONE_FLOORS[id]);
        return (
          <div
            key={id}
            className="absolute inset-x-0"
            style={{
              bottom: `${(from / MAX_ALTITUDE) * 100}%`,
              height: `${((to - from) / MAX_ALTITUDE) * 100}%`,
            }}
          >
            <div className="absolute inset-y-0 start-1/2 w-px bg-white/25" />
            {/* Reads bottom to top, like the climb; a dark backing keeps it AA over clouds. */}
            <span
              className={`absolute top-1/2 start-1/2 -translate-y-1/2 translate-x-1/2 rotate-180 rounded-sm bg-night/80 px-px py-1 text-[10px] leading-none whitespace-nowrap [writing-mode:vertical-rl] ${
                id === current ? 'text-dawn' : 'text-ink-soft'
              }`}
            >
              {ar.zones[id]}
            </span>
          </div>
        );
      })}
      {Array.from({ length: ticks + 1 }, (_, i) => (
        <div
          key={i}
          className={`absolute start-0 h-px bg-white/40 ${i % 7 === 0 ? 'w-2' : 'w-1.5'}`}
          style={{ bottom: `${(i / ticks) * 100}%` }}
        />
      ))}
      {others.map((o) => (
        <div
          key={o.id}
          className="absolute -end-1 size-2.5 rounded-full border border-night transition-[bottom] duration-700 ease-out motion-reduce:transition-none"
          style={{
            bottom: `calc(${Math.min(1, o.altitude / MAX_ALTITUDE) * 100}% - 5px)`,
            backgroundColor: o.color,
          }}
        />
      ))}
      <div
        className="absolute -start-1 size-0 border-y-[5px] border-s-[8px] border-y-transparent border-s-dawn transition-[bottom] duration-700 ease-out motion-reduce:transition-none"
        style={{ bottom: `calc(${at}% - 5px)` }}
      />
    </div>
  );
}
