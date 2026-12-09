import type { Metadata } from 'next';
import { pageMetadata } from '@/lib/seo';
import { ProsePage } from '@/components/ProsePage';
import { pages } from '@/i18n/ar-pages';

const t = pages.terms;

export const metadata: Metadata = pageMetadata({
  title: t.title,
  description: t.description,
  path: '/terms',
});

export default function TermsPage() {
  return <ProsePage title={t.title} updated={t.updated} intro={t.intro} sections={t.sections} />;
}
