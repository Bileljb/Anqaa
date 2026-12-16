import { TIER_IDS, TIER_POINTS } from '@anqa/shared';
import { ar, plural } from '@/i18n/ar';
import { Sprite } from './Sprite';
import { outcomeText } from './tier-style';

/** Bird, flavor text and points for each tier (from tiers.config). */
export function TierLegend({ title }: { title: string }) {
  return (
    <section className="w-full rounded-2xl bg-white/5 p-5 text-start">
      <h2 className="mb-3 text-lg font-bold">{title}</h2>
      <ul className="flex flex-col gap-3">
        {TIER_IDS.map((id) => (
          <li key={id} className="flex items-center gap-3">
            <Sprite id={id} size={32} className="shrink-0" />
            <div className="min-w-0 flex-1">
              <p className="font-bold" style={outcomeText(id)}>
                {ar.tiers[id].name}
              </p>
              <p className="text-sm text-ink-soft">{ar.tiers[id].flavor}</p>
            </div>
            <span className="text-sm font-bold whitespace-nowrap tabular-nums">
              {plural(ar.home.points, TIER_POINTS[id])}
            </span>
          </li>
        ))}
      </ul>
    </section>
  );
}
