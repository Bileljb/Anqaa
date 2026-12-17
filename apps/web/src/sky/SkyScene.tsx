'use client';

import type { ZoneId } from '@anqa/shared';
import { useEffect, useRef, useState } from 'react';
import { ar, fmt } from '@/i18n/ar';
import { gridAtlas } from './atlas';
import { SkyEngine, type OtherBird } from './engine';

/** How long the zone-crossing banner stays up. */
const BANNER_MS = 1500;

/** A special moment and its arguments. */
export type SkyMoment = ['legend'] | ['gem'] | ['zone-crossing', ZoneId];

/** Imperative handle for special moments, so solo and party screens share them (§9.1). */
export interface SkyHandle {
  play(...moment: SkyMoment): void;
}

export interface SkySceneProps {
  /** The local player's altitude in metres; the background and zone follow it alone. */
  altitude: number;
  /** Up to four other players (party rooms), each with a colour and a bird sprite. */
  othersAltitudes?: readonly OtherBird[];
  reducedMotion: boolean;
  /** Receives the handle once the scene is ready, and null when it unmounts. */
  onReady?: (scene: SkyHandle | null) => void;
}

/**
 * Canvas sky behind the play UI (§9.1), loaded lazily (next/dynamic) so it stays out of the
 * initial bundle. Standalone: it knows nothing about runs, only the props above. The
 * grain/scanline/vignette layer sits over the canvas but under the page content.
 */
export default function SkyScene({
  altitude,
  othersAltitudes,
  reducedMotion,
  onReady,
}: SkySceneProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const engineRef = useRef<SkyEngine | null>(null);
  // One banner at a time: a new crossing replaces it (keyed so the animation restarts).
  const [banner, setBanner] = useState<{ zone: ZoneId; key: number } | null>(null);
  const reducedRef = useRef(reducedMotion);
  reducedRef.current = reducedMotion;
  // The first frame starts at these, without easing.
  const initial = useRef({ altitude, reducedMotion, onReady });

  useEffect(() => {
    const { altitude, reducedMotion, onReady } = initial.current;
    const engine = new SkyEngine(canvasRef.current!, gridAtlas(), reducedMotion);
    engine.setAltitude(altitude, true);
    engine.start();
    engineRef.current = engine;
    const onResize = () => engine.resize();
    window.addEventListener('resize', onResize);
    let bannerTimer: ReturnType<typeof setTimeout> | undefined;
    onReady?.({
      play: (...[moment, zone]: SkyMoment) => {
        engine.play(moment);
        // Reduced motion: no banner; the ruler label already shows the new zone.
        if (moment !== 'zone-crossing' || !zone || reducedRef.current) return;
        clearTimeout(bannerTimer);
        setBanner((b) => ({ zone, key: (b?.key ?? 0) + 1 }));
        bannerTimer = setTimeout(() => setBanner(null), BANNER_MS);
      },
    });
    return () => {
      window.removeEventListener('resize', onResize);
      clearTimeout(bannerTimer);
      onReady?.(null);
      engine.destroy();
      engineRef.current = null;
    };
  }, []);

  useEffect(() => {
    engineRef.current?.setAltitude(altitude);
  }, [altitude]);

  useEffect(() => {
    engineRef.current?.setOthers(othersAltitudes ?? []);
  }, [othersAltitudes]);

  useEffect(() => {
    const engine = engineRef.current;
    if (engine && reducedMotion !== initial.current.reducedMotion) {
      initial.current.reducedMotion = reducedMotion;
      engine.setReducedMotion(reducedMotion);
    }
  }, [reducedMotion]);

  return (
    <>
      <div aria-hidden className="pointer-events-none fixed inset-0 -z-10">
        <canvas ref={canvasRef} className="sky-canvas size-full" />
        <div className="sky-texture absolute inset-0" />
      </div>
      {/* Never blocks input; a solid panel keeps it AA over any zone. */}
      <div
        role="status"
        className="pointer-events-none fixed inset-x-0 top-[20%] z-30 flex justify-center px-4"
      >
        {banner && (
          <p
            key={banner.key}
            className="animate-zone-banner rounded-2xl bg-night/85 px-6 py-3 font-display text-3xl text-dawn"
          >
            {fmt(ar.play.zoneEntered, { zone: ar.zones[banner.zone] })}
          </p>
        )}
      </div>
    </>
  );
}
