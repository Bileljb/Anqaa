import type { Metadata } from 'next';
import { pageMetadata } from '@/lib/seo';
import Link from 'next/link';
import { ProsePage } from '@/components/ProsePage';
import { TierLegend } from '@/components/TierLegend';
import { pages } from '@/i18n/ar-pages';

const p = pages.howToPlay;

export const metadata: Metadata = pageMetadata({
  title: p.title,
  description: p.description,
  path: '/how-to-play',
});

export default function HowToPlayPage() {
  return (
    <ProsePage title={p.title} intro={p.intro} sections={p.sections}>
      <TierLegend title={p.tiersTitle} />
      <Link
        href="/play"
        className="rounded-2xl bg-flame px-6 py-4 text-center text-xl font-bold text-night hover:bg-dawn"
      >
        {p.play}
      </Link>
    </ProsePage>
  );
}
