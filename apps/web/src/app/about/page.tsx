import type { Metadata } from 'next';
import { ProsePage } from '@/components/ProsePage';
import { pages } from '@/i18n/ar-pages';

export const metadata: Metadata = {
  title: pages.about.title,
  description: pages.about.description,
  alternates: { canonical: '/about' },
};

export default function AboutPage() {
  return <ProsePage title={pages.about.title} sections={pages.about.sections} />;
}
