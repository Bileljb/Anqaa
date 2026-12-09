import type { Metadata } from 'next';
import { AnalyticsOptOut } from '@/components/AnalyticsOptOut';
import { ar } from '@/i18n/ar';

export const metadata: Metadata = {
  title: ar.privacy.title,
  description: ar.privacy.description,
  alternates: { canonical: '/privacy' },
};

export default function PrivacyPage() {
  return (
    <article className="flex flex-col gap-6 leading-relaxed">
      <header className="flex flex-col gap-2">
        <h1 className="text-3xl font-extrabold">{ar.privacy.title}</h1>
        <p className="text-sm text-ink-soft">{ar.privacy.updated}</p>
        <p>{ar.privacy.intro}</p>
      </header>
      {ar.privacy.sections.map((s) => (
        <section key={s.title} className="flex flex-col gap-2">
          <h2 className="text-xl font-bold">{s.title}</h2>
          {s.body.map((p) => (
            <p key={p} className="text-ink-soft">
              {p}
            </p>
          ))}
        </section>
      ))}
      <section className="flex flex-col gap-2 rounded-2xl bg-white/5 p-4">
        <h2 className="text-xl font-bold">{ar.privacy.choiceTitle}</h2>
        <AnalyticsOptOut />
      </section>
    </article>
  );
}
