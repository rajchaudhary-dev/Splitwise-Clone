import type { Metadata } from 'next';
import { StoreProvider } from '@/lib/store';
import './globals.css';

export const metadata: Metadata = {
  title: 'SquareUp — Shared bills, settled quietly',
  description: 'Track shared bills, split flexibly, simplify group debts, and settle up.',
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>
        <StoreProvider>{children}</StoreProvider>
      </body>
    </html>
  );
}
