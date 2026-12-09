'use client';

import { summarize, type PlayerStats as Stats } from '@anqa/shared';
import { useEffect, useState } from 'react';
import { ar, fmt } from '@/i18n/ar';
import { saveScore } from '@/lib/history';

/** Records today's score on this device, then shows the stats (result screen). */
export function PlayerStats({ dayNumber, score }: { dayNumber: number; score: number }) {
  const [stats, setStats] = useState<Stats | null>(null);

  useEffect(() => {
    setStats(summarize(saveScore(dayNumber, score), dayNumber));
  }, [dayNumber, score]);

  return stats && <StatsTiles stats={stats} />;
}

export function StatsTiles({ stats }: { stats: Stats }) {
  const tiles = [
    { label: ar.stats.streak, value: stats.streak, accent: true },
    { label: ar.stats.played, value: stats.played },
    { label: ar.stats.average, value: stats.average },
    { label: ar.stats.best, value: stats.best },
  ];

  return (
    <section className="flex w-full flex-col gap-3">
      <h2 className="text-start text-lg font-bold">{ar.stats.title}</h2>
      <dl className="grid grid-cols-4 gap-2 text-center">
        {tiles.map((t) => (
          <div key={t.label} className="flex flex-col-reverse rounded-2xl bg-white/5 px-1 py-3">
            <dt className="text-xs text-ink-soft">{t.label}</dt>
            <dd className={`text-2xl font-extrabold tabular-nums ${t.accent ? 'text-flame' : ''}`}>
              {t.value}
            </dd>
          </div>
        ))}
      </dl>
      {stats.maxStreak > stats.streak && (
        <p className="text-center text-sm text-ink-soft">
          {fmt(ar.stats.maxStreak, { n: stats.maxStreak })}
        </p>
      )}
    </section>
  );
}
