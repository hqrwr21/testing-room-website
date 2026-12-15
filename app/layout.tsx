import type { Metadata } from 'next';
import { ProductionLogoBar, ProductionLogoRails } from '@/components/production-logos';
import './globals.css';

export const metadata: Metadata = {
  title: 'Testing Room | Sponsor Screening',
  description: 'Sponsor pre-access screening portal for Testing Room: A Short Film.',
  robots: { index: false, follow: false },
  icons: {
    icon: [
      { url: '/favicon_io/favicon.ico' },
      { url: '/favicon_io/favicon-16x16.png', sizes: '16x16', type: 'image/png' },
      { url: '/favicon_io/favicon-32x32.png', sizes: '32x32', type: 'image/png' },
      { url: '/favicon_io/android-chrome-192x192.png', sizes: '192x192', type: 'image/png' },
      { url: '/favicon_io/android-chrome-512x512.png', sizes: '512x512', type: 'image/png' },
    ],
    shortcut: '/favicon_io/favicon.ico',
    apple: '/favicon_io/apple-touch-icon.png',
  },
  manifest: '/favicon_io/site.webmanifest',
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>
        <ProductionLogoRails />
        <div className="page-frame relative z-10 flex min-h-svh flex-col lg:px-32 xl:px-44">
          <div className="flex flex-1 flex-col">{children}</div>
          <ProductionLogoBar />
        </div>
      </body>
    </html>
  );
}
