import Link from 'next/link';

export default function NotFound() {
  return (
    <main className="flex min-h-full flex-1 flex-col items-center justify-center px-6 text-center text-[#C8102E]">
      <p className="font-mono text-[11px] tracking-[0.28em] uppercase text-[#F2F2F0]/45">ROOM 01 // PRE-RELEASE</p>
      <h1 className="mt-4 text-5xl font-black tracking-tighter uppercase">404</h1>
      <p className="mt-3 font-mono text-xs tracking-[0.2em] uppercase text-[#F2F2F0]/70">THIS CORRIDOR DOES NOT EXIST.</p>
      <Link
        href="/"
        className="mt-8 inline-flex min-h-11 items-center bg-[#C8102E] px-6 font-mono text-xs font-black tracking-[0.22em] text-[#181816] uppercase"
      >
        RETURN TO GATE
      </Link>
    </main>
  );
}
