import type { MetadataRoute } from 'next';
import { SITE_URL } from '@/lib/seo';

/** §19: crawl the content pages; keep the live game, results and API out. */
export default function robots(): MetadataRoute.Robots {
  return {
    rules: { userAgent: '*', allow: '/', disallow: ['/play', '/party', '/api/', '/admin'] },
    sitemap: `${SITE_URL}/sitemap.xml`,
  };
}
