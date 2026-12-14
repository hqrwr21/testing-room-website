import { NextRequest } from 'next/server';
import { json, readSession } from '@/lib/http';
import { clearSponsorJti } from '@/lib/sponsors';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

export async function POST(request: NextRequest) {
  const session = await readSession(request);
  if (session?.role === 'SPONSOR') {
    try {
      await clearSponsorJti(session.sub, session.jti);
    } catch (error) {
      console.error(error);
    }
  }
  return json({ ok: true }, 200, 'clear');
}
