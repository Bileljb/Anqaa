import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { SkyPreview } from '@/components/SkyPreview';

export const metadata: Metadata = { robots: { index: false, follow: false } };

/**
 * Visual check of the sky zones (§9.1) for tests and design review: the scene at `?m=` metres,
 * with sample text in every text color. Exists only when the server runs with SKY_PREVIEW=1.
 * `?rm=1` forces reduced motion; `?moment=legend|gem|zone-crossing` plays a moment.
 */
export default async function SkyPreviewPage({
  searchParams,
}: {
  searchParams: Promise<{ m?: string; rm?: string; moment?: string }>;
}) {
  if (process.env.SKY_PREVIEW !== '1') notFound();
  const { m, rm, moment } = await searchParams;
  return <SkyPreview altitude={Number(m) || 0} reducedMotion={rm === '1'} moment={moment} />;
}
