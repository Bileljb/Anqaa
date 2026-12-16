'use client';

import { summarize, type PlayerStats, type TodayResponse } from '@anqa/shared';
import Link from 'next/link';
import { useEffect, useState } from 'react';
import { ar, fmt } from '@/i18n/ar';
import { api, ApiError } from '@/lib/api';
import { loadHistory } from '@/lib/history';
import { Countdown } from './Countdown';
import { Sprite } from './Sprite';
import { StatsTiles } from './PlayerStats';

type State =
  | { kind: 'unknown' }
  | { kind: 'noSet' }
  | { kind: 'today'; today: TodayResponse; played: boolean; stats: PlayerStats };

const CTA =
  'w-full rounded-2xl bg-flame px-6 py-4 text-xl font-bold text-night shadow-lg shadow-flame/30 transition hover:bg-dawn focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-dawn';

/**
 * Home call to action. Uses this device's history to tell whether today is already played
 * (the run API stays the source of truth: /play shows the result of a finished run).
 */
export function HomeStatus() {
  const [state, setState] = useState<State>({ kind: 'unknown' });

  useEffect(() => {
    api
      .today()
      .then((today) => {
        const history = loadHistory();
        setState({
          kind: 'today',
          today,
          played: today.dayNumber in history,
          stats: summarize(history, today.dayNumber),
        });
      })
      .catch((e: unknown) => {
        // Network trouble: keep the plain "start" button; /play has its own error screen.
        if (e instanceof ApiError && e.status === 503) setState({ kind: 'noSet' });
      });
  }, []);

  if (state.kind === 'noSet') {
    return <p className="rounded-2xl bg-white/5 p-5 text-lg">{ar.play.noSet}</p>;
  }

  if (state.kind === 'today' && state.played) {
    return (
      <div className="flex w-full flex-col items-center gap-6">
        <Countdown resetsAt={state.today.resetsAt} />
        <Link href="/play" className={CTA}>
          {ar.home.seeResult}
        </Link>
        <StatsTiles stats={state.stats} />
      </div>
    );
  }

  const streak = state.kind === 'today' ? state.stats.streak : 0;
  return (
    <div className="flex w-full flex-col items-center gap-3">
      <Link href="/play" className={CTA}>
        {ar.home.start}
      </Link>
      {streak > 0 && (
        <p className="flex items-center gap-1.5 text-sm text-dawn">
          <Sprite id="legend" size={16} />
          {fmt(ar.home.keepStreak, { n: streak })}
        </p>
      )}
    </div>
  );
}
