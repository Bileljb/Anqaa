import type { Metadata } from 'next';
import Link from 'next/link';
import { HomeStatus } from '@/components/HomeStatus';
import { Sprite } from '@/components/Sprite';
import { StorageNotice } from '@/components/StorageNotice';
import { TierLegend } from '@/components/TierLegend';
import { fmt, ar } from '@/i18n/ar';
import { pageMetadata } from '@/lib/seo';

export const metadata: Metadata = pageMetadata({ description: ar.meta.description, path: '/' });

const PROMPT_SECONDS = Number(process.env.PROMPT_SECONDS ?? 30);

export default function HomePage() {
  return (
    <div className="flex flex-1 flex-col items-center justify-center gap-10 text-center">
      <header className="flex flex-col items-center gap-3">
        <Sprite id="legend" size={96} className="motion-safe:animate-blaze" />
        <h1 className="font-display text-6xl">{ar.brand}</h1>
        <p className="text-lg text-dawn">{ar.tagline}</p>
      </header>

      <HomeStatus />

      <Link
        href="/party"
        className="w-full rounded-2xl border-2 border-dawn/60 px-6 py-3 text-lg font-bold text-dawn transition hover:bg-dawn/10 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-dawn"
      >
        {ar.party.homeCta}
      </Link>

      <section className="w-full rounded-2xl bg-white/5 p-5 text-start">
        <h2 className="mb-3 text-lg font-bold">{ar.home.howTitle}</h2>
        <ul className="list-disc space-y-2 ps-5 text-ink-soft">
          {ar.home.how.map((line) => (
            <li key={line}>{fmt(line, { seconds: PROMPT_SECONDS })}</li>
          ))}
        </ul>
        <Link
          href="/how-to-play"
          className="mt-3 inline-block text-dawn underline underline-offset-4"
        >
          {ar.home.howMore}
        </Link>
      </section>

      <TierLegend title={ar.home.tiersTitle} />

      <StorageNotice />
    </div>
  );
}
