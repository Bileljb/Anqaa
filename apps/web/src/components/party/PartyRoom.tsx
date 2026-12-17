'use client';

import { OUTCOME_COLOR } from '@anqa/content/theme';
import {
  cleanRoomCode,
  isRoomCode,
  METERS_PER_POINT,
  PARTY_MIN_PLAYERS,
  PARTY_POLL_MS,
  zoneCrossed,
  type PartyPlayerView,
  type PartyRoomView,
} from '@anqa/shared';
import dynamic from 'next/dynamic';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type FormEvent,
  type KeyboardEvent,
  type ReactNode,
} from 'react';
import { ar, fmt, plural } from '@/i18n/ar';
import { partyApi } from '@/lib/api';
import {
  partyErrorCode,
  partyErrorText,
  savedNickname,
  saveNickname,
  seatColor,
} from '@/lib/party';
import { useReducedMotion } from '@/lib/reduced-motion';
import { zoneForAltitude } from '@/lib/zones';
import type { SkyHandle } from '@/sky/SkyScene';
import { AltitudeRuler, type RulerMarker } from '../Hud';
import { Sprite } from '../Sprite';
import { Timer } from '../Timer';
import { CTA, FIELD } from './PartyHome';

const SkyScene = dynamic(() => import('@/sky/SkyScene'), { ssr: false });

const PANEL = 'rounded-2xl bg-night/85 p-5';
const MAX_INPUT = 64;

type Fatal = 'not_found' | 'started' | 'full' | null;

/** A live party room (§9.2): lobby, rounds, reveals and the podium, polled once a second. */
export function PartyRoom({ code: rawCode }: { code: string }) {
  const code = cleanRoomCode(rawCode);
  const router = useRouter();
  const [view, setView] = useState<PartyRoomView | null>(null);
  const [needJoin, setNeedJoin] = useState(false);
  const [fatal, setFatal] = useState<Fatal>(isRoomCode(code) ? null : 'not_found');
  const [offset, setOffset] = useState(0);
  const versionRef = useRef(0);
  const reducedMotion = useReducedMotion();
  const scene = useRef<SkyHandle | null>(null);
  const onSceneReady = useCallback((h: SkyHandle | null) => {
    scene.current = h;
  }, []);

  const apply = useCallback((v: PartyRoomView) => {
    setOffset(Date.parse(v.serverNow) - Date.now());
    if (v.version === versionRef.current) return;
    versionRef.current = v.version;
    setView(v);
  }, []);

  const poll = useCallback(async () => {
    try {
      apply(await partyApi.state(code));
    } catch (e) {
      const c = partyErrorCode(e);
      if (c === 'not_member') setNeedJoin(true);
      else if (c === 'not_found') setFatal('not_found');
    }
  }, [apply, code]);

  useEffect(() => {
    if (fatal || needJoin) return;
    void poll();
    const id = setInterval(() => void poll(), PARTY_POLL_MS);
    return () => clearInterval(id);
  }, [poll, fatal, needJoin]);

  const me = view?.players.find((p) => p.id === view.you);
  const altitude = (me?.score ?? 0) * METERS_PER_POINT;
  const others = useMemo(() => (view?.players ?? []).filter((p) => p.id !== view?.you), [view]);
  const otherBirds = useMemo(
    () =>
      others.slice(0, 4).map((p) => ({
        altitude: p.score * METERS_PER_POINT,
        color: seatColor(p.seat),
        sprite: 'player' as const,
      })),
    [others],
  );
  const markers: RulerMarker[] = useMemo(
    () =>
      others.map((p) => ({
        id: p.id,
        altitude: p.score * METERS_PER_POINT,
        color: seatColor(p.seat),
      })),
    [others],
  );

  // Sky moments on each reveal: my rare tiers, and a banner when I climb into a new zone.
  const shown = useRef<number | null>(null);
  const revealKey = view?.status === 'reveal' ? view.round : null;
  useEffect(() => {
    if (revealKey === null || !view) return;
    const mine = view.results?.find((r) => r.playerId === view.you);
    if (mine?.outcome === 'gem' || mine?.outcome === 'legend') scene.current?.play(mine.outcome);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- once per revealed round
  }, [revealKey]);
  useEffect(() => {
    const before = shown.current;
    shown.current = altitude;
    if (before === null || altitude <= before) return;
    const zone = zoneCrossed(before, altitude);
    if (zone) scene.current?.play('zone-crossing', zone);
  }, [altitude]);

  const inGame = view && view.status !== 'lobby';

  return (
    <>
      <SkyScene
        altitude={altitude}
        othersAltitudes={otherBirds}
        reducedMotion={reducedMotion}
        onReady={onSceneReady}
      />
      {inGame && <AltitudeRuler altitude={altitude} others={markers} />}
      <div className={`flex flex-1 flex-col gap-6 ${inGame ? 'max-[500px]:pe-2' : ''}`}>
        {fatal ? (
          <Message text={ar.party.errors[fatal]} />
        ) : needJoin ? (
          <JoinForm
            code={code}
            onJoined={(v) => {
              setNeedJoin(false);
              apply(v);
            }}
            onFatal={setFatal}
          />
        ) : !view ? (
          <p className="m-auto text-ink-soft">{ar.play.loading}</p>
        ) : view.status === 'lobby' ? (
          <Lobby view={view} onChange={apply} onLeave={() => router.push('/party')} />
        ) : view.status === 'round' ? (
          <Round key={view.round} view={view} offset={offset} onChange={apply} />
        ) : view.status === 'reveal' ? (
          <Reveal view={view} offset={offset} />
        ) : (
          <Podium view={view} onChange={apply} />
        )}
      </div>
    </>
  );
}

function Message({ text }: { text: string }) {
  return (
    <div className="m-auto flex flex-col items-center gap-4 text-center">
      <Sprite id="player" frame={1} size={96} />
      <p className="text-lg">{text}</p>
      <Link href="/party" className="text-dawn underline underline-offset-4">
        {ar.party.title}
      </Link>
    </div>
  );
}

function JoinForm({
  code,
  onJoined,
  onFatal,
}: {
  code: string;
  onJoined: (v: PartyRoomView) => void;
  onFatal: (f: Fatal) => void;
}) {
  const [nickname, setNickname] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => setNickname(savedNickname()), []);

  async function submit(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const v = await partyApi.join(code, nickname);
      saveNickname(nickname.trim());
      onJoined(v);
    } catch (err) {
      const c = partyErrorCode(err);
      if (c === 'not_found' || c === 'started' || c === 'full') onFatal(c);
      else setError(partyErrorText(err));
      setBusy(false);
    }
  }

  return (
    <form onSubmit={submit} className={`${PANEL} m-auto flex w-full flex-col gap-4`}>
      <h1 className="text-center font-display text-3xl">{fmt(ar.party.joinTitle, { code })}</h1>
      <label htmlFor="nick" className="font-bold">
        {ar.party.nickname}
      </label>
      <input
        id="nick"
        dir="auto"
        autoFocus
        maxLength={16}
        value={nickname}
        onChange={(e) => setNickname(e.target.value)}
        placeholder={ar.party.nicknameHint}
        className={FIELD}
      />
      <button type="submit" disabled={busy} className={CTA}>
        {ar.party.join}
      </button>
      <p role="alert" className="min-h-6 text-center text-dawn">
        {error}
      </p>
    </form>
  );
}

function PlayerRow({ p, you, right }: { p: PartyPlayerView; you: string; right?: ReactNode }) {
  return (
    <li className="flex items-center gap-3 rounded-xl bg-white/5 px-3 py-2">
      <span
        aria-hidden
        className="size-3.5 shrink-0 rounded-full"
        style={{ backgroundColor: seatColor(p.seat) }}
      />
      <span className={`flex-1 truncate ${p.away ? 'text-ink-soft' : ''}`} dir="auto">
        {p.nickname}
        {p.id === you && <span className="text-ink-soft"> ({ar.party.you})</span>}
      </span>
      {p.isHost && <span className="text-xs text-dawn">{ar.party.host}</span>}
      {p.away && <span className="text-xs text-ink-soft">{ar.party.away}</span>}
      {right}
    </li>
  );
}

function Lobby({
  view,
  onChange,
  onLeave,
}: {
  view: PartyRoomView;
  onChange: (v: PartyRoomView) => void;
  onLeave: () => void;
}) {
  const [copied, setCopied] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const url = typeof window === 'undefined' ? '' : `${window.location.origin}/party/${view.code}`;
  const invite = fmt(ar.party.inviteText, { code: view.code, url });
  const isHost = view.players.find((p) => p.id === view.you)?.isHost ?? false;
  const present = view.players.filter((p) => !p.away).length;

  async function start() {
    setBusy(true);
    setError(null);
    try {
      onChange(await partyApi.start(view.code));
    } catch (e) {
      setError(partyErrorText(e));
    } finally {
      setBusy(false);
    }
  }

  async function copy() {
    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // Clipboard blocked: the link is still visible to copy by hand.
    }
  }

  async function leave() {
    await partyApi.leave(view.code).catch(() => undefined);
    onLeave();
  }

  return (
    <div className="flex flex-1 flex-col gap-5">
      <section className={`${PANEL} flex flex-col items-center gap-3 text-center`}>
        <h1 className="text-lg font-bold">{ar.party.lobby}</h1>
        <p className="text-sm text-ink-soft">{ar.party.code}</p>
        <p dir="ltr" className="font-mono text-4xl tracking-[0.3em] text-dawn">
          {view.code}
        </p>
        <p className="text-sm text-ink-soft">{ar.party.shareInvite}</p>
        <div className="grid w-full grid-cols-2 gap-2">
          <a
            href={`https://wa.me/?text=${encodeURIComponent(invite)}`}
            target="_blank"
            rel="noopener noreferrer"
            className="rounded-xl bg-[#25d366] py-3 font-bold text-night"
          >
            {ar.party.whatsapp}
          </a>
          <button
            type="button"
            onClick={() => void copy()}
            className="rounded-xl bg-white/10 py-3 font-bold"
          >
            {copied ? ar.party.copied : ar.party.copyLink}
          </button>
        </div>
      </section>

      <section className={PANEL}>
        <div className="mb-3 flex items-center justify-between">
          <h2 className="font-bold">{ar.party.players}</h2>
          <span className="text-ink-soft">
            {fmt(ar.party.count, { n: view.players.length, max: view.maxPlayers })}
          </span>
        </div>
        <ul className="flex flex-col gap-2">
          {view.players.map((p) => (
            <PlayerRow key={p.id} p={p} you={view.you} />
          ))}
        </ul>
      </section>

      {isHost ? (
        <div className="flex flex-col gap-2">
          <button
            type="button"
            disabled={busy || present < PARTY_MIN_PLAYERS}
            onClick={() => void start()}
            className={CTA}
          >
            {ar.party.start}
          </button>
          {present < PARTY_MIN_PLAYERS && (
            <p className="text-center text-sm text-ink-soft">{ar.party.needTwo}</p>
          )}
        </div>
      ) : (
        <p className={`${PANEL} text-center text-ink-soft`}>{ar.party.waitingHost}</p>
      )}
      <p role="alert" className="min-h-6 text-center text-dawn">
        {error}
      </p>
      <button
        type="button"
        onClick={() => void leave()}
        className="mx-auto rounded-full bg-night/85 px-4 py-2 text-sm text-ink-soft underline underline-offset-4"
      >
        {ar.party.leave}
      </button>
    </div>
  );
}

function Round({
  view,
  offset,
  onChange,
}: {
  view: PartyRoomView;
  offset: number;
  onChange: (v: PartyRoomView) => void;
}) {
  const [input, setInput] = useState('');
  const [message, setMessage] = useState<string | null>(null);
  const [pending, setPending] = useState<{ input: string; display: string } | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const deadlineMs = Date.parse(view.deadline!) - offset;
  const [totalMs] = useState(() => Math.max(deadlineMs - Date.now(), 1));
  const mine = view.yourAnswer;

  async function send(text: string, confirmCorrection: boolean) {
    setSubmitting(true);
    try {
      const res = await partyApi.answer(view.code, { input: text, confirmCorrection });
      if (res.status === 'accepted') {
        setMessage(null);
        setPending(null);
        onChange(await partyApi.state(view.code));
      } else if (res.status === 'correction') {
        setPending({ input: text, display: res.correction.display });
        setMessage(fmt(ar.play.correction, { display: res.correction.display }));
      } else if (res.status === 'invalid') {
        setPending(null);
        setMessage(ar.invalid[res.reason]);
      } else setMessage(ar.play.timeout);
    } catch {
      setMessage(ar.play.error);
    } finally {
      setSubmitting(false);
    }
  }

  function submit(e: FormEvent) {
    e.preventDefault();
    if (submitting || mine) return;
    void send(input, pending !== null && pending.input === input);
  }

  function onExpire() {
    // An untouched «هل تقصد…؟» counts as the answer, as in solo play.
    if (!mine && !submitting && pending !== null && pending.input === input) void send(input, true);
  }

  function onKeyDown(e: KeyboardEvent<HTMLInputElement>) {
    if (e.key === 'Enter' && (e.nativeEvent.isComposing || e.keyCode === 229)) e.preventDefault();
  }

  return (
    <div className="flex flex-1 flex-col gap-6">
      <header className="flex items-center justify-between gap-4">
        <p className="text-sm text-ink-soft">
          {fmt(ar.party.roundOf, { n: view.round, total: view.totalRounds })}
        </p>
        <Timer deadlineMs={deadlineMs} totalMs={totalMs} onExpire={onExpire} />
      </header>
      <h1 className="text-3xl leading-relaxed font-extrabold">{view.prompt}</h1>

      {mine ? (
        <p className={`${PANEL} text-center text-lg`}>
          {fmt(ar.party.sent, { display: mine.display })}
        </p>
      ) : (
        <form onSubmit={submit} className="flex flex-col gap-3">
          <input
            autoFocus
            dir="auto"
            enterKeyHint="send"
            autoComplete="off"
            autoCorrect="off"
            spellCheck={false}
            maxLength={MAX_INPUT}
            value={input}
            onChange={(e) => {
              setInput(e.target.value);
              if (message && !pending) setMessage(null);
            }}
            onKeyDown={onKeyDown}
            placeholder={ar.play.placeholder}
            aria-label={ar.play.placeholder}
            aria-describedby="party-message"
            className="w-full rounded-2xl border-2 border-white/15 bg-night/60 px-5 py-4 text-xl outline-none placeholder:text-ink-soft/60 focus:border-dawn"
          />
          <p id="party-message" aria-live="polite" className="min-h-6 text-dawn">
            {message}
          </p>
          <button type="submit" disabled={submitting} className={CTA}>
            {ar.play.submit}
          </button>
        </form>
      )}

      <ul className="flex flex-wrap justify-center gap-2" aria-label={ar.party.players}>
        {view.players.map((p) => (
          <li
            key={p.id}
            className={`flex items-center gap-2 rounded-full bg-night/85 px-3 py-1 text-sm ${p.away ? 'opacity-60' : ''}`}
          >
            <span
              aria-hidden
              className="size-2.5 rounded-full"
              style={{ backgroundColor: seatColor(p.seat) }}
            />
            <span dir="auto">{p.nickname}</span>
            {p.answered && (
              <span style={{ color: OUTCOME_COLOR.rare }} aria-label={ar.party.answeredTick}>
                ✓
              </span>
            )}
          </li>
        ))}
      </ul>
    </div>
  );
}

/** Seconds left until an ISO deadline (server clock), refreshed four times a second. */
function useSecondsLeft(deadline: string | null, offset: number): number {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), 250);
    return () => clearInterval(id);
  }, []);
  if (!deadline) return 0;
  return Math.max(0, Math.ceil((Date.parse(deadline) - offset - now) / 1000));
}

function Reveal({ view, offset }: { view: PartyRoomView; offset: number }) {
  const left = useSecondsLeft(view.deadline, offset);
  const byId = new Map(view.players.map((p) => [p.id, p]));
  const rows = [...(view.results ?? [])].sort((a, b) => b.points - a.points);
  const last = view.round >= view.totalRounds;
  return (
    <div className="flex flex-1 flex-col gap-5">
      <p className="text-sm text-ink-soft">
        {fmt(ar.party.roundOf, { n: view.round, total: view.totalRounds })}
      </p>
      <h1 className="text-2xl leading-relaxed font-extrabold">{view.prompt}</h1>
      <section className={PANEL} aria-live="polite">
        <h2 className="mb-3 font-bold">{ar.party.reveal}</h2>
        <ul className="flex flex-col gap-2">
          {rows.map((r) => {
            const p = byId.get(r.playerId);
            if (!p) return null;
            const won = view.roundWinners.includes(r.playerId);
            return (
              <li
                key={r.playerId}
                className={`flex items-center gap-3 rounded-xl px-3 py-2 ${won ? 'bg-dawn/15 ring-1 ring-dawn' : 'bg-white/5'}`}
              >
                <Sprite id={r.outcome} size={36} />
                <div className="flex min-w-0 flex-1 flex-col">
                  <span className="flex items-center gap-2 text-sm text-ink-soft">
                    <span
                      aria-hidden
                      className="size-2.5 rounded-full"
                      style={{ backgroundColor: seatColor(p.seat) }}
                    />
                    <span dir="auto" className="truncate">
                      {p.nickname}
                    </span>
                    {won && <span className="text-dawn">· {ar.party.winner}</span>}
                  </span>
                  <span dir="auto" className="truncate text-lg font-bold">
                    {r.display ?? ar.party.noAnswer}
                  </span>
                </div>
                <div className="text-end">
                  <p className="font-bold" style={{ color: OUTCOME_COLOR[r.outcome] }}>
                    {r.outcome === 'timeout' ? ar.play.timeout : ar.tiers[r.outcome].name}
                  </p>
                  <p className="text-sm text-ink-soft">+{r.points}</p>
                </div>
              </li>
            );
          })}
        </ul>
      </section>
      <p className="text-center text-ink-soft" aria-live="off">
        {fmt(last ? ar.party.lastRound : ar.party.nextIn, { s: left })}
      </p>
    </div>
  );
}

function Podium({ view, onChange }: { view: PartyRoomView; onChange: (v: PartyRoomView) => void }) {
  const ranked = [...view.players].sort((a, b) => b.score - a.score);
  const isHost = view.players.find((p) => p.id === view.you)?.isHost ?? false;
  const myPlace = ranked.findIndex((p) => p.id === view.you);
  const me = ranked[myPlace];
  const [error, setError] = useState<string | null>(null);
  const meters = (me?.score ?? 0) * METERS_PER_POINT;
  const zone = ar.zones[zoneForAltitude(meters).id];
  const shareText =
    myPlace === 0
      ? fmt(ar.party.shareWin, { zone, meters })
      : fmt(ar.party.sharePlace, { place: ar.party.places[myPlace] ?? '', zone, meters });
  const url = typeof window === 'undefined' ? '' : window.location.origin;

  async function rematch() {
    setError(null);
    try {
      onChange(await partyApi.rematch(view.code));
    } catch (e) {
      setError(partyErrorText(e));
    }
  }

  // Second place on the left, first in the middle (highest perch), third on the right.
  const order = [ranked[1], ranked[0], ranked[2]];
  const heights = ['h-20', 'h-28', 'h-14'];

  return (
    <div className="flex flex-1 flex-col gap-6">
      <h1 className="text-center font-display text-4xl">{ar.party.podium}</h1>
      <div className="flex items-end justify-center gap-3" dir="ltr">
        {order.map((p, i) =>
          p ? (
            <div key={p.id} className="flex w-24 flex-col items-center gap-1">
              <Sprite id="player" frame={i === 1 ? 1 : 0} size={i === 1 ? 64 : 48} />
              <span dir="auto" className="max-w-full truncate text-sm font-bold">
                {p.nickname}
              </span>
              <div
                className={`flex w-full items-start justify-center rounded-t-xl pt-2 font-bold text-night ${heights[i]}`}
                style={{ backgroundColor: seatColor(p.seat) }}
              >
                {p.score}
              </div>
            </div>
          ) : null,
        )}
      </div>
      <section className={PANEL}>
        <ol className="flex flex-col gap-2">
          {ranked.map((p) => (
            <PlayerRow
              key={p.id}
              p={p}
              you={view.you}
              right={
                <span className="text-end text-sm">
                  <span className="block font-bold">{plural(ar.home.points, p.score)}</span>
                  <span className="text-ink-soft">
                    {fmt(ar.party.reached, {
                      zone: ar.zones[zoneForAltitude(p.score * METERS_PER_POINT).id],
                    })}
                  </span>
                </span>
              }
            />
          ))}
        </ol>
      </section>
      <a
        href={`https://wa.me/?text=${encodeURIComponent(`${shareText}\n${url}`)}`}
        target="_blank"
        rel="noopener noreferrer"
        className="rounded-2xl bg-[#25d366] py-3 text-center font-bold text-night"
      >
        {ar.party.shareResult}
      </a>
      {isHost ? (
        <button type="button" onClick={() => void rematch()} className={CTA}>
          {ar.party.rematch}
        </button>
      ) : (
        <p className={`${PANEL} text-center text-ink-soft`}>{ar.party.waitingRematch}</p>
      )}
      <p role="alert" className="min-h-6 text-center text-dawn">
        {error}
      </p>
      <Link href="/" className="mx-auto text-ink-soft underline underline-offset-4">
        {ar.results.home}
      </Link>
    </div>
  );
}
