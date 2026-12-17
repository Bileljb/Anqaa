import { existsSync } from 'node:fs';
import type { NextConfig } from 'next';

// Next only reads apps/web/.env*; also pick up the shared repo-root .env (same as the API).
if (existsSync('../../.env')) process.loadEnvFile('../../.env');

const apiUrl = process.env.API_URL ?? 'http://localhost:4000';

const nextConfig: NextConfig = {
  transpilePackages: ['@anqa/shared', '@anqa/content'],
  poweredByHeader: false,
  // E2E and size checks build elsewhere, so they never overwrite a running dev server's .next.
  distDir: process.env.NEXT_DIST_DIR || '.next',
  // Optional fixed link in the share text; unset → the player's current origin (e.g. the tunnel URL).
  env: {
    NEXT_PUBLIC_BASE_URL: process.env.PUBLIC_BASE_URL ?? '',
    // Public Turnstile site key (§8.7); empty = no widget (the API then needs no token in dev).
    NEXT_PUBLIC_TURNSTILE_SITE_KEY: process.env.TURNSTILE_SITE_KEY ?? '',
    // V1.8, each optional: Umami analytics and browser error reports (Sentry DSNs are public).
    NEXT_PUBLIC_UMAMI_WEBSITE_ID: process.env.UMAMI_WEBSITE_ID ?? '',
    NEXT_PUBLIC_UMAMI_SRC: process.env.UMAMI_SRC ?? '',
    NEXT_PUBLIC_SENTRY_DSN: process.env.SENTRY_DSN_WEB ?? '',
  },
  // Linting runs once at the repo root (`pnpm lint`).
  eslint: { ignoreDuringBuilds: true },
  // Same-origin /api so the player cookie/header story stays simple and no CORS is needed.
  async rewrites() {
    return [{ source: '/api/:path*', destination: `${apiUrl}/api/:path*` }];
  },
};

export default nextConfig;
