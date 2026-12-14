import { randomUUID } from 'crypto';
import { NextRequest } from 'next/server';
import { ADMIN_SESSION_MS, ADMIN_SESSION_SECONDS } from '@/lib/constants';
import { parseDevice } from '@/lib/device';
import { requiredEnv } from '@/lib/env';
import { json, publicError } from '@/lib/http';
import { constantTimeEqual, getClientIp, hashIp } from '@/lib/ip';
import { isValidSponsorCode, normalizeSponsorCode } from '@/lib/keys';
import { signSession } from '@/lib/jwt';
import { allowVerifyAttempt } from '@/lib/limiter';
import { recordInvalidAttempt, verifySponsor } from '@/lib/sponsors';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

export async function POST(request: NextRequest) {
  try {
    const device = parseDevice(request.headers.get('user-agent'));
    const ipHash = hashIp(getClientIp(request));
    const allowed = await allowVerifyAttempt(ipHash);
    if (!allowed) {
      return json({ error: 'TOO MANY ATTEMPTS // TRY AGAIN SHORTLY.' }, 429);
    }

    let body: unknown;
    try {
      body = await request.json();
    } catch {
      return json({ error: 'KEY REQUIRED.' }, 400);
    }
    const raw =
      typeof body === 'object' && body !== null && 'code' in body && typeof (body as { code: unknown }).code === 'string'
        ? (body as { code: string }).code.trim()
        : '';
    if (!raw) return json({ error: 'KEY REQUIRED.' }, 400);

    if (constantTimeEqual(raw, requiredEnv('ADMIN_MASTER_KEY'))) {
      const token = await signSession(
        { role: 'ADMIN', sub: 'admin', jti: randomUUID() },
        Date.now() + ADMIN_SESSION_MS,
      );
      return json({ role: 'ADMIN' }, 200, { value: token, maxAge: ADMIN_SESSION_SECONDS });
    }

    const code = normalizeSponsorCode(raw);
    if (!isValidSponsorCode(code)) {
      await recordInvalidAttempt(device, ipHash);
      return json({ error: 'ACCESS DENIED // INVALID KEY.' }, 401);
    }

    const result = await verifySponsor(code, device, ipHash);
    if (result.type === 'invalid') {
      return json({ error: 'ACCESS DENIED // INVALID KEY.' }, 401);
    }
    if (result.type === 'revoked') {
      return json({ state: 'REVOKED', code: result.code, sponsorName: result.sponsorName }, 403);
    }
    if (result.type === 'expired') {
      return json({ state: 'EXPIRED', code: result.code, sponsorName: result.sponsorName }, 410);
    }

    const expiresMs = Date.parse(result.expiresAt);
    const serverMs = Date.parse(result.serverNow);
    const maxAge = Math.max(1, Math.floor((expiresMs - serverMs) / 1000));
    const token = await signSession(
      {
        role: 'SPONSOR',
        sub: result.sponsorId,
        jti: result.jti,
        code: result.code,
        sponsorName: result.sponsorName,
      },
      expiresMs,
    );
    return json(
      {
        role: 'SPONSOR',
        isFirstActivation: result.isFirstActivation,
        session: {
          code: result.code,
          sponsorName: result.sponsorName,
          expiresAt: result.expiresAt,
          serverNow: result.serverNow,
        },
        playback: result.playback,
      },
      200,
      { value: token, maxAge },
    );
  } catch (error) {
    return publicError(error);
  }
}
