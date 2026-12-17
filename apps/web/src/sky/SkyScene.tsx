'use client';

import { useEffect, useRef } from 'react';
import { gridAtlas } from './atlas';
import { SkyEngine, type OtherBird, type SceneMoment } from './engine';

/** Imperative handle for special moments, so solo and party screens share them (§9.1). */
export interface SkyHandle {
  play(moment: SceneMoment): void;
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
    onReady?.({ play: (moment) => engine.play(moment) });
    return () => {
      window.removeEventListener('resize', onResize);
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
    <div aria-hidden className="pointer-events-none fixed inset-0 -z-10">
      <canvas ref={canvasRef} className="sky-canvas size-full" />
      <div className="sky-texture absolute inset-0" />
    </div>
  );
}
