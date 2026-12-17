'use client';

import { useEffect, useRef } from 'react';
import { gridAtlas } from './atlas';
import { SkyEngine, type BurstTier } from './engine';

interface Props {
  /** Bird altitude in metres. */
  altitude: number;
  /** A new object fires a pixel burst for that tier (gem or Anqa). */
  burst: { n: number; tier: BurstTier } | null;
}

const REDUCED = '(prefers-reduced-motion: reduce)';

/**
 * Canvas sky behind the play UI, loaded lazily (next/dynamic) so it stays out of the initial
 * bundle. The grain/scanline/vignette layer sits over the canvas but under the page content.
 */
export default function SkyScene({ altitude, burst }: Props) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const engineRef = useRef<SkyEngine | null>(null);
  const altitudeRef = useRef(altitude);

  useEffect(() => {
    const media = window.matchMedia(REDUCED);
    const engine = new SkyEngine(canvasRef.current!, gridAtlas(), media.matches);
    engine.setAltitude(altitudeRef.current, true);
    engine.start();
    engineRef.current = engine;
    const onResize = () => engine.resize();
    const onMotion = () => engine.setReducedMotion(media.matches);
    window.addEventListener('resize', onResize);
    media.addEventListener('change', onMotion);
    return () => {
      window.removeEventListener('resize', onResize);
      media.removeEventListener('change', onMotion);
      engine.destroy();
      engineRef.current = null;
    };
  }, []);

  useEffect(() => {
    altitudeRef.current = altitude;
    engineRef.current?.setAltitude(altitude);
  }, [altitude]);

  useEffect(() => {
    if (burst) engineRef.current?.burst(burst.tier);
  }, [burst]);

  return (
    <div aria-hidden className="pointer-events-none fixed inset-0 -z-10">
      <canvas ref={canvasRef} className="sky-canvas size-full" />
      <div className="sky-texture absolute inset-0" />
    </div>
  );
}
