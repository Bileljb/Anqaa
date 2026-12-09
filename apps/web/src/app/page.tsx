import { TIER_EMOJI, TIER_IDS, TIER_POINTS } from '@anqa/shared';
import { HomeStatus } from '@/components/HomeStatus';
import { StorageNotice } from '@/components/StorageNotice';
import { OUTCOME_TEXT } from '@/components/tier-style';
import { fmt, plural, ar } from '@/i18n/ar';

const PROMPT_SECONDS = Number(process.env.PROMPT_SECONDS ?? 30);

export default function HomePage() {
  return (
    <div className="flex flex-1 flex-col items-center justify-center gap-10 text-center">
      <header className="flex flex-col items-center gap-3">
        <span aria-hidden className="text-7xl motion-safe:animate-blaze">
          🔥
        </span>
        <h1 className="text-5xl font-extrabold tracking-tight">{ar.brand}</h1>
        <p className="text-lg text-dawn">{ar.tagline}</p>
      </header>

      <HomeStatus />

      <section className="w-full rounded-2xl bg-white/5 p-5 text-start">
        <h2 className="mb-3 text-lg font-bold">{ar.home.howTitle}</h2>
        <ul className="list-disc space-y-2 ps-5 text-ink-soft">
          {ar.home.how.map((line) => (
            <li key={line}>{fmt(line, { seconds: PROMPT_SECONDS })}</li>
          ))}
        </ul>
      </section>

      <section className="w-full rounded-2xl bg-white/5 p-5 text-start">
        <h2 className="mb-3 text-lg font-bold">{ar.home.tiersTitle}</h2>
        <ul className="flex flex-col gap-3">
          {TIER_IDS.map((id) => (
            <li key={id} className="flex items-center gap-3">
              <span aria-hidden className="text-2xl">
                {TIER_EMOJI[id]}
              </span>
              <div className="min-w-0 flex-1">
                <p className={`font-bold ${OUTCOME_TEXT[id]}`}>{ar.tiers[id].name}</p>
                <p className="text-sm text-ink-soft">{ar.tiers[id].flavor}</p>
              </div>
              <span className="text-sm font-bold whitespace-nowrap tabular-nums">
                {plural(ar.home.points, TIER_POINTS[id])}
              </span>
            </li>
          ))}
        </ul>
      </section>

      <StorageNotice />
    </div>
  );
}
