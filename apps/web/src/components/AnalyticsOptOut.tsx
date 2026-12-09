'use client';

import { useEffect, useState } from 'react';
import { ar } from '@/i18n/ar';
import { analyticsOptedOut, setAnalyticsOptOut } from '@/lib/analytics';

export function AnalyticsOptOut() {
  const [optedOut, setOptedOut] = useState<boolean | null>(null);

  useEffect(() => setOptedOut(analyticsOptedOut()), []);

  if (optedOut === null) return null;
  return (
    <div className="flex flex-col items-start gap-2">
      <p aria-live="polite">{optedOut ? ar.privacy.optedOut : ar.privacy.optedIn}</p>
      <button
        type="button"
        onClick={() => {
          setAnalyticsOptOut(!optedOut);
          setOptedOut(!optedOut);
        }}
        className="rounded-xl bg-white/10 px-4 py-2 font-bold hover:bg-white/20"
      >
        {optedOut ? ar.privacy.optIn : ar.privacy.optOut}
      </button>
    </div>
  );
}
