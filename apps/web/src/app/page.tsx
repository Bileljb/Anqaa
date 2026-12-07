import Link from 'next/link';
import { fmt, ar } from '@/i18n/ar';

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

      <Link
        href="/play"
        className="w-full rounded-2xl bg-flame px-6 py-4 text-xl font-bold text-night shadow-lg shadow-flame/30 transition hover:bg-dawn focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-dawn"
      >
        {ar.home.start}
      </Link>

      <section className="w-full rounded-2xl bg-white/5 p-5 text-start">
        <h2 className="mb-3 text-lg font-bold">{ar.home.howTitle}</h2>
        <ul className="list-disc space-y-2 ps-5 text-ink-soft">
          {ar.home.how.map((line) => (
            <li key={line}>{fmt(line, { seconds: PROMPT_SECONDS })}</li>
          ))}
        </ul>
      </section>
    </div>
  );
}
