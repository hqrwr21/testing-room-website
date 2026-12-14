import { NextRequest } from 'next/server';
import { parseDevice } from '@/lib/device';
import { json, publicError, readSession } from '@/lib/http';
import { getClientIp, hashIp } from '@/lib/ip';
import { toggleRevoke } from '@/lib/sponsors';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

export async function POST(
  request: NextRequest,
  context: { params: Promise<{ code: string }> },
) {
  try {
    const session = await readSession(request);
    if (!session) return json({ error: 'ACCESS DENIED // SESSION REQUIRED.' }, 401);
    if (session.role !== 'ADMIN') return json({ error: 'ADMIN CLEARANCE REQUIRED.' }, 403);

    let action: 'KILL' | 'RESTORE' | 'TOGGLE' = 'TOGGLE';
    try {
      const body = await request.json();
      if (body && (body.action === 'KILL' || body.action === 'RESTORE')) action = body.action;
    } catch {
      action = 'TOGGLE';
    }

    const { code } = await context.params;
    const device = parseDevice(request.headers.get('user-agent'));
    const ipHash = hashIp(getClientIp(request));
    const result = await toggleRevoke(code, action, device, ipHash);
    if (result.type === 'missing') return json({ error: 'KEY NOT FOUND.' }, 404);
    if (result.type === 'closed') {
      return json(
        {
          error: 'OBSERVATION CLOSED // KEY EXPIRED.',
          serverNow: result.serverNow,
          sponsor: result.sponsor,
        },
        409,
      );
    }
    return json({
      action: result.action,
      serverNow: result.serverNow,
      sponsor: result.sponsor,
    });
  } catch (error) {
    return publicError(error);
  }
}
