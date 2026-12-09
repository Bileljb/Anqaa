import type { Metadata } from 'next';
import { pageMetadata } from '@/lib/seo';
import { ProsePage } from '@/components/ProsePage';
import { pages } from '@/i18n/ar-pages';

export const metadata: Metadata = pageMetadata({
  title: pages.about.metaTitle,
  description: pages.about.description,
  path: '/about',
});

export default function AboutPage() {
  return <ProsePage title={pages.about.title} sections={pages.about.sections} />;
}
