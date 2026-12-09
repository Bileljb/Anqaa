import type { Metadata, Viewport } from 'next';
import { Cairo } from 'next/font/google';
import { Monitoring } from '@/components/Monitoring';
import { SiteFooter } from '@/components/SiteFooter';
import { ar } from '@/i18n/ar';
import './globals.css';

const cairo = Cairo({
  subsets: ['arabic', 'latin'],
  display: 'swap',
  variable: '--font-cairo',
});

const OG_IMAGE = { url: '/og.png', width: 1200, height: 630, alt: ar.meta.ogAlt };

export const metadata: Metadata = {
  // Absolute og:image URLs need the public origin; unset → Next falls back to localhost.
  ...(process.env.NEXT_PUBLIC_BASE_URL && {
    metadataBase: new URL(process.env.NEXT_PUBLIC_BASE_URL),
  }),
  title: { default: `${ar.brand} — ${ar.tagline}`, template: `%s · ${ar.brand}` },
  description: ar.meta.description,
  // Static image in V1; dynamic per-score image in V2 (§8.8).
  openGraph: {
    type: 'website',
    locale: 'ar_SA',
    siteName: ar.brand,
    title: `${ar.brand} — ${ar.tagline}`,
    description: ar.meta.description,
    images: [OG_IMAGE],
  },
  twitter: { card: 'summary_large_image', images: [OG_IMAGE] },
  // V0 prototype: keep everything out of search until V1.10 (§19.6).
  robots: { index: false, follow: false },
};

export const viewport: Viewport = {
  themeColor: '#0b1530',
  width: 'device-width',
  initialScale: 1,
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="ar" dir="rtl" className={cairo.variable}>
      <body className="flex min-h-dvh flex-col font-sans antialiased">
        <main className="mx-auto flex w-full max-w-md flex-1 flex-col px-4 py-6">{children}</main>
        <SiteFooter />
        <Monitoring />
      </body>
    </html>
  );
}
