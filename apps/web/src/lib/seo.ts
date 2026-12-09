import type { Metadata } from 'next';
import { ar } from '@/i18n/ar';

/**
 * Public origin for canonical URLs, the sitemap and og:image (§19). PUBLIC_BASE_URL in
 * production; the dev server's origin otherwise (Next also falls back to localhost).
 */
export const SITE_URL = (process.env.NEXT_PUBLIC_BASE_URL || 'http://localhost:3000').replace(
  /\/$/,
  '',
);

export const OG_IMAGE = { url: '/og.png', width: 1200, height: 630, alt: ar.meta.ogAlt };

/** Indexable pages, for the sitemap (§19.2). Run, results and API stay out (noindex). */
export const INDEXABLE_PATHS = [
  '/',
  '/how-to-play',
  '/about',
  '/contact',
  '/privacy',
  '/terms',
] as const;

/** Unique title and description, canonical URL and matching Open Graph/Twitter tags. */
export function pageMetadata({
  title,
  description,
  path,
}: {
  title?: string;
  description: string;
  path: (typeof INDEXABLE_PATHS)[number];
}): Metadata {
  const fullTitle = title ? `${title} · ${ar.brand}` : `${ar.brand} — ${ar.tagline}`;
  return {
    ...(title ? { title } : {}),
    description,
    alternates: { canonical: path },
    openGraph: {
      type: 'website',
      locale: 'ar_SA',
      siteName: ar.brand,
      url: path,
      title: fullTitle,
      description,
      images: [OG_IMAGE],
    },
    twitter: { card: 'summary_large_image', title: fullTitle, description, images: [OG_IMAGE] },
  };
}
