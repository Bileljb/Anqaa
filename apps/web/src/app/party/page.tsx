import type { Metadata } from 'next';
import { PartyHome } from '@/components/party/PartyHome';
import { ar } from '@/i18n/ar';

// Rooms are private and short-lived: keep them out of search (§19).
export const metadata: Metadata = {
  title: ar.party.title,
  robots: { index: false, follow: true },
};

export default function PartyPage() {
  return <PartyHome />;
}
