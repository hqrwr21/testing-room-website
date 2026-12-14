import { NextRequest } from 'next/server';
import { parseDevice } from './device';
import { json, publicError, readSession } from './http';
import { getClientIp, hashIp } from './ip';
import { heartbeatSponsor } from './sponsors';

export async function handleHeartbeat(request: NextRequest) {
  try {
    const session = await readSession(request);
    if (!session || session.role !== 'SPONSOR') {
      return json({ error: 'ACCESS DENIED // SESSION REQUIRED.' }, 401);
    }
    const device = parseDevice(request.headers.get('user-agent'));
    const ipHash = hashIp(getClientIp(request));
    const result = await heartbeatSponsor(session.sub, session.jti, device, ipHash);

    if (result.type === 'unauthorized') {
      return json({ error: 'ACCESS DENIED // SESSION REQUIRED.' }, 401);
    }
    if (result.type === 'superseded') {
      return json(
        { status: 'SUPERSEDED', error: 'SESSION SUPERSEDED // SIGN IN AGAIN.' },
        401,
      );
    }
    if (result.type === 'revoked') {
      return json(
        { status: 'REVOKED', code: result.code, sponsorName: result.sponsorName },
        403,
      );
    }
    if (result.type === 'expired') {
      return json(
        { status: 'EXPIRED', code: result.code, sponsorName: result.sponsorName },
        410,
      );
    }
    return json({
      status: 'ACTIVE',
      expiresAt: result.expiresAt,
      serverNow: result.serverNow,
      refreshedHlsUrl: result.playback?.hlsUrl ?? null,
      tokenExpiresInSec: result.playback?.tokenExpiresInSec ?? null,
      code: result.code,
      sponsorName: result.sponsorName,
    });
  } catch (error) {
    return publicError(error);
  }
}
