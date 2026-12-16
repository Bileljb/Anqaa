import type { Metadata, Viewport } from 'next';
import { Cairo, Lalezar } from 'next/font/google';
import { Monitoring } from '@/components/Monitoring';
import { SiteFooter } from '@/components/SiteFooter';
import { ar } from '@/i18n/ar';
import { OG_IMAGE, SITE_URL } from '@/lib/seo';
import './globals.css';

const cairo = Cairo({
  subsets: ['arabic', 'latin'],
  display: 'swap',
  variable: '--font-cairo',
});

// Display face for tier names and the title. Self-hosted by next/font; not preloaded, so the
// browser fetches only the Arabic unicode-range subset, and only on pages that use it.
const lalezar = Lalezar({
  weight: '400',
  subsets: ['arabic'],
  display: 'swap',
  preload: false,
  variable: '--font-lalezar',
});

const GOOGLE_VERIFICATION = process.env.GOOGLE_SITE_VERIFICATION;

/**
 * Site-wide defaults (§19). Content pages set their own title, description, canonical URL and
 * Open Graph tags through pageMetadata; the static og:image becomes per-score in V2 (§8.8).
 */
export const metadata: Metadata = {
  // Absolute canonical and og:image URLs need the public origin (PUBLIC_BASE_URL).
  metadataBase: new URL(SITE_URL),
  title: { default: `${ar.brand} — ${ar.tagline}`, template: `%s · ${ar.brand}` },
  description: ar.meta.description,
  openGraph: {
    type: 'website',
    locale: 'ar_SA',
    siteName: ar.brand,
    title: `${ar.brand} — ${ar.tagline}`,
    description: ar.meta.description,
    images: [OG_IMAGE],
  },
  twitter: { card: 'summary_large_image', images: [OG_IMAGE] },
  ...(GOOGLE_VERIFICATION && { verification: { google: GOOGLE_VERIFICATION } }),
};

export const viewport: Viewport = {
  themeColor: '#0b1530',
  width: 'device-width',
  initialScale: 1,
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="ar" dir="rtl" className={`${cairo.variable} ${lalezar.variable}`}>
      <body className="flex min-h-dvh flex-col font-sans antialiased">
        <main className="mx-auto flex w-full max-w-md flex-1 flex-col px-4 py-6">{children}</main>
        <SiteFooter />
        <Monitoring />
      </body>
    </html>
  );
}
