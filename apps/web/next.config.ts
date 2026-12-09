import { existsSync } from 'node:fs';
import type { NextConfig } from 'next';

// Next only reads apps/web/.env*; also pick up the shared repo-root .env (same as the API).
if (existsSync('../../.env')) process.loadEnvFile('../../.env');

const apiUrl = process.env.API_URL ?? 'http://localhost:4000';

const nextConfig: NextConfig = {
  transpilePackages: ['@anqa/shared'],
  poweredByHeader: false,
  // Optional fixed link in the share text; unset → the player's current origin (e.g. the tunnel URL).
  env: {
    NEXT_PUBLIC_BASE_URL: process.env.PUBLIC_BASE_URL ?? '',
    // Public Turnstile site key (§8.7); empty = no widget (the API then needs no token in dev).
    NEXT_PUBLIC_TURNSTILE_SITE_KEY: process.env.TURNSTILE_SITE_KEY ?? '',
  },
  // Linting runs once at the repo root (`pnpm lint`).
  eslint: { ignoreDuringBuilds: true },
  // Same-origin /api so the player cookie/header story stays simple and no CORS is needed.
  async rewrites() {
    return [{ source: '/api/:path*', destination: `${apiUrl}/api/:path*` }];
  },
};

export default nextConfig;
