import { NextRequest } from 'next/server';
import { handleHeartbeat } from '@/lib/session-handler';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

/** Alias of GET /api/session/heartbeat. */
export function GET(request: NextRequest) {
  return handleHeartbeat(request);
}
