import type { Metadata } from 'next';
import { pageMetadata } from '@/lib/seo';
import { pages } from '@/i18n/ar-pages';

const c = pages.contact;
// Set CONTACT_EMAIL before launch (AdSense and the privacy page rely on a working contact).
const EMAIL = process.env.CONTACT_EMAIL;

export const metadata: Metadata = pageMetadata({
  title: c.title,
  description: c.description,
  path: '/contact',
});

export default function ContactPage() {
  return (
    <article className="flex flex-col gap-6 leading-relaxed">
      <h1 className="text-3xl font-extrabold">{c.title}</h1>
      <p>{c.intro}</p>
      <section className="rounded-2xl bg-white/5 p-5">
        {EMAIL ? (
          <p>
            {c.email}{' '}
            <a href={`mailto:${EMAIL}`} dir="ltr" className="font-bold text-dawn underline">
              {EMAIL}
            </a>
          </p>
        ) : (
          <p className="text-ink-soft">{c.noEmail}</p>
        )}
      </section>
      <ul className="list-disc space-y-2 ps-5 text-ink-soft">
        {c.tips.map((tip) => (
          <li key={tip}>{tip}</li>
        ))}
      </ul>
    </article>
  );
}
