import type { Metadata } from 'next';
import './globals.css';

export const metadata: Metadata = {
  title: 'Testing Room | Sponsor Screening',
  description: 'Sponsor pre-access screening portal for Testing Room: A Short Film.',
  robots: { index: false, follow: false },
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
