import Link from 'next/link';
import { pages } from '@/i18n/ar-pages';

const LINKS = [
  { href: '/how-to-play', label: pages.footer.howToPlay },
  { href: '/about', label: pages.footer.about },
  { href: '/contact', label: pages.footer.contact },
  { href: '/privacy', label: pages.footer.privacy },
  { href: '/terms', label: pages.footer.terms },
] as const;

export function SiteFooter() {
  return (
    <footer className="mx-auto w-full max-w-md px-4 pt-2 pb-8">
      <nav aria-label={pages.footer.label}>
        <ul className="flex flex-wrap justify-center gap-x-4 gap-y-2 text-sm text-ink-soft">
          {LINKS.map((l) => (
            <li key={l.href}>
              <Link href={l.href} className="underline-offset-4 hover:text-ink hover:underline">
                {l.label}
              </Link>
            </li>
          ))}
        </ul>
      </nav>
    </footer>
  );
}
