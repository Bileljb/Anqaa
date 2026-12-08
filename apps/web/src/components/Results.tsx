import {
  MAX_SCORE,
  TIER_EMOJI,
  TIMEOUT_EMOJI,
  buildShareText,
  type FinishResponse,
} from '@anqa/shared';
import Link from 'next/link';
import { fmt, ar } from '@/i18n/ar';
import { ShareButtons } from './ShareButtons';
import { OUTCOME_TEXT } from './tier-style';

export function Results({ data }: { data: FinishResponse }) {
  const shareText = buildShareText({
    title: ar.brand,
    dayNumber: data.dayNumber,
    score: data.score,
    outcomes: data.perPrompt.map((p) => p.outcome),
  });

  return (
    <div className="flex flex-1 flex-col gap-8">
      <header className="flex flex-col items-center gap-2 text-center">
        <p className="text-ink-soft">{fmt(ar.results.day, { n: data.dayNumber })}</p>
        <h1 className="text-xl font-bold">{ar.results.title}</h1>
        <span aria-hidden className="text-7xl motion-safe:animate-rise">
          {TIER_EMOJI[data.band]}
        </span>
        <p className="text-6xl font-extrabold tabular-nums">{data.score}</p>
        <p className="text-ink-soft">{fmt(ar.results.outOf, { max: MAX_SCORE })}</p>
        <p className={`text-2xl font-bold ${OUTCOME_TEXT[data.band]}`}>
          {fmt(ar.results.band, { name: ar.results.bands[data.band] })}
        </p>
      </header>

      <ShareButtons text={shareText} />

      <section>
        <h2 className="mb-3 text-lg font-bold">{ar.results.yourAnswers}</h2>
        <ol className="divide-y divide-white/10 rounded-2xl bg-white/5">
          {data.perPrompt.map((p) => {
            const o = p.outcome;
            return (
              <li key={p.position} className="flex items-center gap-3 p-4">
                <span aria-hidden className="text-2xl">
                  {o === 'timeout' ? TIMEOUT_EMOJI : TIER_EMOJI[o]}
                </span>
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm text-ink-soft">{p.prompt}</p>
                  <p className="truncate font-bold" dir="auto">
                    {p.display ?? ar.results.noAnswer}
                  </p>
                </div>
                <div className="text-end">
                  <p className={`text-sm font-bold ${OUTCOME_TEXT[o]}`}>
                    {o === 'timeout' ? ar.play.timeout : ar.tiers[o].name}
                  </p>
                  <p className="font-bold tabular-nums">{p.points}</p>
                </div>
              </li>
            );
          })}
        </ol>
      </section>

      <footer className="flex flex-col items-center gap-4 text-center">
        <p className="text-dawn">{ar.results.comeBack}</p>
        <Link href="/" className="text-ink-soft underline underline-offset-4 hover:text-ink">
          {ar.results.home}
        </Link>
      </footer>
    </div>
  );
}
