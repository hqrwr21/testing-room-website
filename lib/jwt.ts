import { jwtVerify, SignJWT } from 'jose';
import { SESSION_COOKIE } from './constants';
import { requiredEnv } from './env';

export type SessionRole = 'ADMIN' | 'SPONSOR';

export type SessionClaims = {
  role: SessionRole;
  jti: string;
  sub: string;
  code?: string;
  sponsorName?: string;
};

function secretKey(): Uint8Array {
  return new TextEncoder().encode(requiredEnv('JWT_SECRET'));
}

export async function signSession(claims: SessionClaims, expiresAtMs: number): Promise<string> {
  const builder = new SignJWT({
    role: claims.role,
    code: claims.code,
    sponsorName: claims.sponsorName,
  })
    .setProtectedHeader({ alg: 'HS256' })
    .setSubject(claims.sub)
    .setJti(claims.jti)
    .setIssuedAt()
    .setExpirationTime(Math.floor(expiresAtMs / 1000));
  return builder.sign(secretKey());
}

export async function verifySessionToken(token: string): Promise<SessionClaims> {
  const { payload } = await jwtVerify(token, secretKey(), { algorithms: ['HS256'] });
  if ((payload.role !== 'ADMIN' && payload.role !== 'SPONSOR') || !payload.jti || !payload.sub) {
    throw new Error('invalid session');
  }
  return {
    role: payload.role,
    jti: payload.jti,
    sub: payload.sub,
    code: typeof payload.code === 'string' ? payload.code : undefined,
    sponsorName: typeof payload.sponsorName === 'string' ? payload.sponsorName : undefined,
  };
}

export function sessionCookieOptions(maxAgeSeconds: number): {
  httpOnly: true;
  secure: boolean;
  sameSite: 'strict';
  path: string;
  maxAge: number;
} {
  return {
    httpOnly: true,
    secure: process.env.NODE_ENV === 'production',
    sameSite: 'strict',
    path: '/',
    maxAge: maxAgeSeconds,
  };
}

export { SESSION_COOKIE };
