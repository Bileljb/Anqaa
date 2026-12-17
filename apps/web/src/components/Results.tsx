import { MAX_SCORE, buildShareText, type FinishResponse, type PromptResult } from '@anqa/shared';
import Link from 'next/link';
import { fmt, plural, ar } from '@/i18n/ar';
import { shareZoneLine, zoneForScore } from '@/lib/zones';
import { BellCurve } from './BellCurve';
import { Countdown } from './Countdown';
import { Feedback } from './Feedback';
import { PlayerStats } from './PlayerStats';
import { ShareButtons } from './ShareButtons';
import { Sprite } from './Sprite';
import { outcomeText } from './tier-style';

export function Results({ data }: { data: FinishResponse }) {
  const shareText = buildShareText({
    title: ar.brand,
    dayNumber: data.dayNumber,
    score: data.score,
    outcomes: data.perPrompt.map((p) => p.outcome),
    zoneLine: shareZoneLine(data.score),
  });

  return (
    <div className="flex flex-1 flex-col gap-8">
      <header className="flex flex-col items-center gap-2 text-center">
        <p className="text-ink-soft">{fmt(ar.results.day, { n: data.dayNumber })}</p>
        <h1 className="text-xl font-bold">{ar.results.title}</h1>
        <Sprite id={data.band} size={96} className="motion-safe:animate-rise" />
        <p className="text-6xl font-extrabold tabular-nums">{data.score}</p>
        <p className="text-ink-soft">{fmt(ar.results.outOf, { max: MAX_SCORE })}</p>
        <p className="font-display text-3xl" style={outcomeText(data.band)}>
          {fmt(ar.results.band, { name: ar.results.bands[data.band] })}
        </p>
        <p className="text-ink-soft">
          {fmt(ar.results.reachedZone, { zone: zoneForScore(data.score).name })}
        </p>
      </header>

      <BellCurve
        score={data.score}
        percentile={data.percentile}
        histogram={data.histogram}
        sample={data.sample}
      />

      <ShareButtons text={shareText} />

      <PlayerStats dayNumber={data.dayNumber} score={data.score} />

      <section>
        <h2 className="mb-3 text-lg font-bold">{ar.results.yourAnswers}</h2>
        <ol className="divide-y divide-white/10 rounded-2xl bg-white/5">
          {data.perPrompt.map((p) => (
            <PromptRow key={p.position} p={p} />
          ))}
        </ol>
      </section>

      <Feedback dayNumber={data.dayNumber} />

      <footer className="flex flex-col items-center gap-4 text-center">
        <Countdown resetsAt={data.resetsAt} />
        <Link href="/" className="text-ink-soft underline underline-offset-4 hover:text-ink">
          {ar.results.home}
        </Link>
      </footer>
    </div>
  );
}

function PromptRow({ p }: { p: PromptResult }) {
  const o = p.outcome;
  return (
    <li className="flex flex-col gap-2 p-4">
      <div className="flex items-center gap-3">
        <Sprite id={o} size={32} className="shrink-0" />
        <div className="min-w-0 flex-1">
          <p className="truncate text-sm text-ink-soft">{p.prompt}</p>
          <p className="truncate font-bold" dir="auto">
            {p.display ?? ar.results.noAnswer}
          </p>
          {p.display !== null && (
            <p className="text-xs text-ink-soft">{plural(ar.results.othersChose, p.othersCount)}</p>
          )}
        </div>
        <div className="text-end">
          <p className="text-sm font-bold" style={outcomeText(o)}>
            {o === 'timeout' ? ar.play.timeout : ar.tiers[o].name}
          </p>
          <p className="font-bold tabular-nums">{p.points}</p>
        </div>
      </div>
      <details className="group text-sm">
        <summary className="cursor-pointer select-none text-ink-soft hover:text-ink">
          {ar.results.top5}
        </summary>
        {p.top5.length === 0 ? (
          <p className="mt-2 text-ink-soft">{ar.results.top5Empty}</p>
        ) : (
          <ol className="mt-2 flex flex-col gap-1">
            {p.top5.map((t, i) => (
              <li
                key={t.display}
                className={`flex justify-between rounded-lg px-3 py-1 ${
                  t.display === p.display ? 'bg-dawn/15 font-bold text-dawn' : 'bg-white/5'
                }`}
              >
                <span className="flex gap-2">
                  <span className="tabular-nums text-ink-soft">{i + 1}</span>
                  <bdi>{t.display}</bdi>
                </span>
                <span className="tabular-nums text-ink-soft">{t.count}</span>
              </li>
            ))}
          </ol>
        )}
      </details>
    </li>
  );
}
