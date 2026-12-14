import { NextRequest } from 'next/server';
import { parseDevice } from '@/lib/device';
import { json, publicError, readSession } from '@/lib/http';
import { getClientIp, hashIp } from '@/lib/ip';
import { createSponsor, listSponsors, parseAccessMinutes } from '@/lib/sponsors';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

async function requireAdmin(request: NextRequest) {
  const session = await readSession(request);
  if (!session) return json({ error: 'ACCESS DENIED // SESSION REQUIRED.' }, 401);
  if (session.role !== 'ADMIN') return json({ error: 'ADMIN CLEARANCE REQUIRED.' }, 403);
  return null;
}

export async function GET(request: NextRequest) {
  try {
    const denied = await requireAdmin(request);
    if (denied) return denied;
    const device = parseDevice(request.headers.get('user-agent'));
    const ipHash = hashIp(getClientIp(request));
    const result = await listSponsors(device, ipHash);
    return json(result);
  } catch (error) {
    return publicError(error);
  }
}

export async function POST(request: NextRequest) {
  try {
    const denied = await requireAdmin(request);
    if (denied) return denied;
    let body: unknown;
    try {
      body = await request.json();
    } catch {
      return json({ error: 'SPONSOR NAME REQUIRED.' }, 400);
    }
    const record = typeof body === 'object' && body !== null ? (body as Record<string, unknown>) : {};
    const sponsorName = typeof record.sponsorName === 'string' ? record.sponsorName : '';
    const code = typeof record.code === 'string' ? record.code : undefined;
    const accessMinutes = parseAccessMinutes(record.accessMinutes);
    if (accessMinutes === 'invalid') {
      return json({ error: 'DURATION MUST BE A WHOLE NUMBER OF MINUTES > 0.' }, 400);
    }
    const created = await createSponsor({ sponsorName, code, accessMinutes });
    if (created.type === 'bad_name') return json({ error: 'SPONSOR NAME REQUIRED.' }, 400);
    if (created.type === 'bad_code') return json({ error: 'INVALID KEY FORMAT.' }, 400);
    if (created.type === 'bad_duration') {
      return json({ error: 'DURATION MUST BE A WHOLE NUMBER OF MINUTES > 0.' }, 400);
    }
    if (created.type === 'duplicate') return json({ error: 'KEY ALREADY ASSIGNED.' }, 409);
    return json({ serverNow: created.serverNow, sponsor: created.sponsor }, 201);
  } catch (error) {
    return publicError(error);
  }
}
