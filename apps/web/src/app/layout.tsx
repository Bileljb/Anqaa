import type { Metadata, Viewport } from 'next';
import { Cairo } from 'next/font/google';
import { ar } from '@/i18n/ar';
import './globals.css';

const cairo = Cairo({
  subsets: ['arabic', 'latin'],
  display: 'swap',
  variable: '--font-cairo',
});

export const metadata: Metadata = {
  title: { default: `${ar.brand} — ${ar.tagline}`, template: `%s · ${ar.brand}` },
  description: ar.meta.description,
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
      <body className="font-sans antialiased">
        <main className="mx-auto flex min-h-dvh w-full max-w-md flex-col px-4 py-6">
          {children}
        </main>
      </body>
    </html>
  );
}
