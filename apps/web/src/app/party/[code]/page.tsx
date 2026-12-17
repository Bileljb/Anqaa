import type { Metadata } from 'next';
import { PartyRoom } from '@/components/party/PartyRoom';
import { ar } from '@/i18n/ar';

export const metadata: Metadata = {
  title: ar.party.title,
  robots: { index: false, follow: false },
};

export default async function PartyRoomPage({ params }: { params: Promise<{ code: string }> }) {
  const { code } = await params;
  return <PartyRoom code={code} />;
}
