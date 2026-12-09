'use client';

import { SUGGESTION_MAX_LENGTH } from '@anqa/shared';
import { useEffect, useState, type FormEvent } from 'react';
import { ar } from '@/i18n/ar';
import { api } from '@/lib/api';
import { turnstileToken } from '@/lib/turnstile';

const ratedKey = (day: number) => `anqa.rated.${day}`;

/** 1–5 rating of today's set and a prompt-suggestion box (§3.3). */
export function Feedback({ dayNumber }: { dayNumber: number }) {
  const [rated, setRated] = useState<number | null>(null);
  const [ratingFailed, setRatingFailed] = useState(false);

  useEffect(() => {
    try {
      const stored = Number(localStorage.getItem(ratedKey(dayNumber)));
      if (stored >= 1 && stored <= 5) setRated(stored);
    } catch {
      // Storage blocked: the player may be asked again, which is harmless.
    }
  }, [dayNumber]);

  async function rate(rating: number) {
    setRated(rating);
    setRatingFailed(false);
    try {
      await api.feedback({ rating });
      try {
        localStorage.setItem(ratedKey(dayNumber), String(rating));
      } catch {
        // See above.
      }
    } catch {
      setRated(null);
      setRatingFailed(true);
    }
  }

  return (
    <section className="flex flex-col gap-4 rounded-2xl bg-white/5 p-4">
      <div className="flex flex-col items-center gap-2 text-center">
        <h2 className="font-bold">{ar.feedback.question}</h2>
        {rated === null ? (
          <div className="flex gap-1" role="group" aria-label={ar.feedback.question}>
            {[1, 2, 3, 4, 5].map((n) => (
              <button
                key={n}
                type="button"
                onClick={() => void rate(n)}
                aria-label={ar.feedback.stars[n - 1]}
                className="rounded-lg px-1.5 text-3xl text-ink-soft/50 transition hover:scale-110 hover:text-dawn focus-visible:text-dawn focus-visible:outline-2 focus-visible:outline-dawn"
              >
                ★
              </button>
            ))}
          </div>
        ) : (
          <p className="text-dawn" aria-live="polite">
            {'★'.repeat(rated)} {ar.feedback.thanks}
          </p>
        )}
        {ratingFailed && <p className="text-sm text-flame">{ar.play.error}</p>}
      </div>
      <Suggestion />
    </section>
  );
}

function Suggestion() {
  const [text, setText] = useState('');
  const [state, setState] = useState<'idle' | 'sending' | 'sent' | 'error'>('idle');

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (text.trim().length < 3 || state === 'sending') return;
    setState('sending');
    try {
      await api.suggest({ text, turnstileToken: await turnstileToken() });
      setState('sent');
      setText('');
    } catch {
      setState('error');
    }
  }

  if (state === 'sent') {
    return (
      <p className="text-center text-sm text-dawn" aria-live="polite">
        {ar.feedback.suggestThanks}
      </p>
    );
  }

  return (
    <details className="text-sm">
      <summary className="cursor-pointer text-center text-ink-soft select-none hover:text-ink">
        {ar.feedback.suggestTitle}
      </summary>
      <form onSubmit={submit} className="mt-3 flex flex-col gap-2">
        <textarea
          value={text}
          onChange={(e) => setText(e.target.value)}
          maxLength={SUGGESTION_MAX_LENGTH}
          rows={2}
          dir="auto"
          placeholder={ar.feedback.suggestPlaceholder}
          aria-label={ar.feedback.suggestTitle}
          className="w-full resize-none rounded-xl border-2 border-white/15 bg-white/5 px-3 py-2 outline-none placeholder:text-ink-soft/60 focus:border-dawn"
        />
        <div className="flex items-center justify-between gap-3">
          <span className="text-xs text-ink-soft tabular-nums">
            {text.length}/{SUGGESTION_MAX_LENGTH}
          </span>
          <button
            type="submit"
            disabled={text.trim().length < 3 || state === 'sending'}
            className="rounded-xl bg-white/10 px-4 py-2 font-bold hover:bg-white/20 disabled:opacity-50"
          >
            {ar.feedback.suggestSend}
          </button>
        </div>
        {state === 'error' && <p className="text-flame">{ar.play.error}</p>}
      </form>
    </details>
  );
}
