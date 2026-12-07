import type { NextConfig } from 'next';

const apiUrl = process.env.API_URL ?? 'http://localhost:4000';

const nextConfig: NextConfig = {
  transpilePackages: ['@anqa/shared'],
  poweredByHeader: false,
  // Linting runs once at the repo root (`pnpm lint`).
  eslint: { ignoreDuringBuilds: true },
  // Same-origin /api so the player cookie/header story stays simple and no CORS is needed.
  async rewrites() {
    return [{ source: '/api/:path*', destination: `${apiUrl}/api/:path*` }];
  },
};

export default nextConfig;
