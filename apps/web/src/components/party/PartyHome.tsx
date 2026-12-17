'use client';

import { cleanRoomCode, isRoomCode, PARTY_MAX_PLAYERS, PARTY_MIN_PLAYERS } from '@anqa/shared';
import { useRouter } from 'next/navigation';
import { useEffect, useState, type FormEvent } from 'react';
import { ar } from '@/i18n/ar';
import { partyApi } from '@/lib/api';
import { partyErrorText, savedNickname, saveNickname } from '@/lib/party';
import { turnstileToken } from '@/lib/turnstile';
import { Sprite } from '../Sprite';

const COUNTS = Array.from(
  { length: PARTY_MAX_PLAYERS - PARTY_MIN_PLAYERS + 1 },
  (_, i) => PARTY_MIN_PLAYERS + i,
);

export const FIELD =
  'w-full rounded-2xl border-2 border-white/15 bg-night/60 px-5 py-3 text-lg outline-none placeholder:text-ink-soft/60 focus:border-dawn';
export const CTA =
  'w-full rounded-2xl bg-flame px-6 py-4 text-xl font-bold text-night transition hover:bg-dawn disabled:opacity-60 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-dawn';

/** Create a room (nickname + player count) or join one by code (§9.2). */
export function PartyHome() {
  const router = useRouter();
  const [nickname, setNickname] = useState('');
  const [max, setMax] = useState(4);
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Until React is running, a tap would submit the form natively and reload the page.
  const [ready, setReady] = useState(false);
  useEffect(() => {
    setNickname(savedNickname());
    setReady(true);
  }, []);

  async function create(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const room = await partyApi.create(max, nickname, await turnstileToken());
      saveNickname(nickname.trim());
      router.push(`/party/${room.code}`);
    } catch (err) {
      setError(partyErrorText(err));
      setBusy(false);
    }
  }

  async function join(e: FormEvent) {
    e.preventDefault();
    const clean = cleanRoomCode(code);
    if (!isRoomCode(clean)) {
      setError(ar.party.errors.not_found);
      return;
    }
    setBusy(true);
    setError(null);
    try {
      await partyApi.join(clean, nickname);
      saveNickname(nickname.trim());
      router.push(`/party/${clean}`);
    } catch (err) {
      setError(partyErrorText(err));
      setBusy(false);
    }
  }

  return (
    <div className="flex flex-1 flex-col gap-8">
      <header className="flex flex-col items-center gap-3 text-center">
        <div className="flex -space-x-3 rtl:space-x-reverse">
          {[0, 1, 2].map((i) => (
            <Sprite key={i} id="player" frame={i % 2} size={56} />
          ))}
        </div>
        <h1 className="font-display text-4xl">{ar.party.title}</h1>
        <p className="text-ink-soft">{ar.party.intro}</p>
      </header>

      <div className="flex flex-col gap-2 rounded-2xl bg-night/80 p-5">
        <label htmlFor="nickname" className="font-bold">
          {ar.party.nickname}
        </label>
        <input
          id="nickname"
          dir="auto"
          autoComplete="nickname"
          maxLength={16}
          value={nickname}
          onChange={(e) => setNickname(e.target.value)}
          placeholder={ar.party.nicknameHint}
          className={FIELD}
        />
      </div>

      <form onSubmit={create} className="flex flex-col gap-4 rounded-2xl bg-night/80 p-5">
        <fieldset className="flex flex-col gap-2">
          <legend className="mb-2 font-bold">{ar.party.players}</legend>
          <div className="grid grid-cols-4 gap-2">
            {COUNTS.map((n) => (
              <button
                key={n}
                type="button"
                aria-pressed={max === n}
                onClick={() => setMax(n)}
                className={`rounded-xl border-2 py-3 text-xl font-bold ${
                  max === n ? 'border-dawn bg-dawn/15 text-dawn' : 'border-white/15'
                }`}
              >
                {n}
              </button>
            ))}
          </div>
        </fieldset>
        <button type="submit" disabled={!ready || busy} className={CTA}>
          {busy ? ar.party.creating : ar.party.create}
        </button>
      </form>

      <form onSubmit={join} className="flex flex-col gap-3 rounded-2xl bg-night/80 p-5">
        <label htmlFor="code" className="font-bold">
          {ar.party.orJoin}
        </label>
        <div className="flex gap-2">
          <input
            id="code"
            dir="ltr"
            autoCapitalize="characters"
            autoComplete="off"
            maxLength={8}
            value={code}
            onChange={(e) => setCode(e.target.value)}
            placeholder={ar.party.code}
            className={`${FIELD} text-center font-mono tracking-[0.3em] uppercase`}
          />
          <button
            type="submit"
            disabled={!ready || busy}
            className="shrink-0 rounded-2xl bg-white/10 px-6 font-bold hover:bg-white/20 disabled:opacity-60"
          >
            {ar.party.join}
          </button>
        </div>
      </form>

      <p role="alert" className="min-h-6 text-center text-dawn">
        {error}
      </p>
    </div>
  );
}
