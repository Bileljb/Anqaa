'use client';

import Script from 'next/script';
import { useEffect } from 'react';

const UMAMI_ID = process.env.NEXT_PUBLIC_UMAMI_WEBSITE_ID;
const UMAMI_SRC = process.env.NEXT_PUBLIC_UMAMI_SRC || 'https://cloud.umami.is/script.js';
const SENTRY_DSN = process.env.NEXT_PUBLIC_SENTRY_DSN;

/**
 * Loads Umami (analytics) and Sentry (browser errors) only when configured (V1.8). Sentry is
 * imported lazily so players download nothing extra while it is off. No session replay, no
 * tracing, no user data; input values are never attached to events.
 */
export function Monitoring() {
  useEffect(() => {
    if (!SENTRY_DSN) return;
    void import('@sentry/browser').then((Sentry) =>
      Sentry.init({
        dsn: SENTRY_DSN,
        environment: process.env.NODE_ENV,
        tracesSampleRate: 0,
        dataCollection: {
          userInfo: false,
          cookies: false,
          httpHeaders: false,
          httpBodies: [],
          urlQueryParams: false,
          stackFrameVariables: false,
        },
      }),
    );
  }, []);

  if (!UMAMI_ID) return null;
  return <Script src={UMAMI_SRC} data-website-id={UMAMI_ID} strategy="afterInteractive" />;
}
