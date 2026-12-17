'use client';

import { TIER_IDS } from '@anqa/shared';
import dynamic from 'next/dynamic';
import { useCallback } from 'react';
import { ar, fmt } from '@/i18n/ar';
import type { SceneMoment } from '@/sky/engine';
import type { SkyHandle } from '@/sky/SkyScene';
import { AltitudeRuler } from './Hud';
import { outcomeText } from './tier-style';

const SkyScene = dynamic(() => import('@/sky/SkyScene'), { ssr: false });

const MOMENTS: readonly string[] = ['legend', 'gem', 'zone-crossing'] satisfies SceneMoment[];

/** Test page body: the sky at a fixed altitude with the text styles used over it. */
export function SkyPreview({
  altitude,
  reducedMotion,
  moment,
}: {
  altitude: number;
  reducedMotion: boolean;
  moment?: string | undefined;
}) {
  const onReady = useCallback(
    (scene: SkyHandle | null) => {
      if (scene && moment && MOMENTS.includes(moment)) scene.play(moment as SceneMoment);
    },
    [moment],
  );

  return (
    <>
      <SkyScene altitude={altitude} reducedMotion={reducedMotion} onReady={onReady} />
      <AltitudeRuler altitude={altitude} />
      <div className="flex flex-1 flex-col gap-6 max-[500px]:pe-2" data-testid="sky-preview">
        <p className="text-sm text-ink-soft">{fmt(ar.play.promptOf, { n: 1, total: 7 })}</p>
        <h1 className="text-3xl font-bold">اذكر مدينة عربية</h1>
        <div className="w-full rounded-2xl border-2 border-white/15 bg-night/40 px-5 py-4 text-xl text-ink-soft/60">
          {ar.play.placeholder}
        </div>
        <p className="text-sm text-dawn">{fmt(ar.play.correction, { display: 'القاهرة' })}</p>
        <ul className="flex flex-col gap-1 text-center">
          {TIER_IDS.map((t) => (
            <li key={t} className="font-display text-3xl" style={outcomeText(t)}>
              {ar.tiers[t].name}
            </li>
          ))}
        </ul>
        <ol className="divide-y divide-white/10 rounded-2xl bg-white/5">
          {TIER_IDS.map((t) => (
            <li key={t} className="flex justify-between p-3 text-sm">
              <span className="text-ink-soft">{ar.tiers[t].flavor}</span>
              <span className="font-bold" style={outcomeText(t)}>
                {ar.tiers[t].name}
              </span>
            </li>
          ))}
        </ol>
      </div>
    </>
  );
}
