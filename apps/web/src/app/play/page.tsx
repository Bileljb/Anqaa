import type { Metadata } from 'next';
import { Game } from '@/components/Game';
import { ar } from '@/i18n/ar';

// The live game and results are personal and change every day: keep them out of search (§19).
export const metadata: Metadata = {
  title: ar.play.title,
  robots: { index: false, follow: true },
};

export default function PlayPage() {
  return <Game />;
}
