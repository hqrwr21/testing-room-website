'use client';

import { ProductionLogoBar, ProductionLogoRails } from '@/components/production-logos';
import './globals.css';

export default function GlobalError({ reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return (
    <html lang="en">
      <body className="bg-[#181816] text-[#C8102E]">
        <ProductionLogoRails />
        <div className="page-frame relative z-10 flex min-h-svh flex-col lg:px-32 xl:px-44">
          <main className="flex flex-1 flex-col items-center justify-center px-6 text-center">
          <p className="font-mono text-[11px] tracking-[0.28em] uppercase text-[#F2F2F0]/45">ROOM 01 // PRE-RELEASE</p>
          <h1 className="mt-4 text-4xl font-black tracking-tighter uppercase">SIGNAL LOST</h1>
          <button
            type="button"
            onClick={() => reset()}
            className="mt-8 inline-flex min-h-11 items-center bg-[#C8102E] px-6 font-mono text-xs font-black tracking-[0.22em] text-[#181816] uppercase"
          >
            RETRY
          </button>
          </main>
          <ProductionLogoBar />
        </div>
      </body>
    </html>
  );
}
