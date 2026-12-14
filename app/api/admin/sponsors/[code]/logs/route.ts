import { NextRequest } from 'next/server';
import { json, publicError, readSession } from '@/lib/http';
import { listSponsorLogs } from '@/lib/sponsors';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

export async function GET(
  request: NextRequest,
  context: { params: Promise<{ code: string }> },
) {
  try {
    const session = await readSession(request);
    if (!session) return json({ error: 'ACCESS DENIED // SESSION REQUIRED.' }, 401);
    if (session.role !== 'ADMIN') return json({ error: 'ADMIN CLEARANCE REQUIRED.' }, 403);
    const { code } = await context.params;
    const result = await listSponsorLogs(code);
    if (!result) return json({ error: 'KEY NOT FOUND.' }, 404);
    return json(result);
  } catch (error) {
    return publicError(error);
  }
}
