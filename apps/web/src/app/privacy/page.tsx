import type { Metadata } from 'next';
import { pageMetadata } from '@/lib/seo';
import { AnalyticsOptOut } from '@/components/AnalyticsOptOut';
import { ProsePage } from '@/components/ProsePage';
import { ar } from '@/i18n/ar';

export const metadata: Metadata = pageMetadata({
  title: ar.privacy.title,
  description: ar.privacy.description,
  path: '/privacy',
});

export default function PrivacyPage() {
  return (
    <ProsePage
      title={ar.privacy.title}
      updated={ar.privacy.updated}
      intro={ar.privacy.intro}
      sections={ar.privacy.sections}
    >
      <section className="flex flex-col gap-2 rounded-2xl bg-white/5 p-4">
        <h2 className="text-xl font-bold">{ar.privacy.choiceTitle}</h2>
        <AnalyticsOptOut />
      </section>
    </ProsePage>
  );
}
