import { NextRequest, NextResponse } from 'next/server';
import { ConfigError } from './env';
import { SESSION_COOKIE, sessionCookieOptions, verifySessionToken, type SessionClaims } from './jwt';

type CookieWrite = { value: string; maxAge: number } | 'clear';

export function json(body: unknown, status = 200, cookie?: CookieWrite): NextResponse {
  const response = NextResponse.json(body, {
    status,
    headers: { 'Cache-Control': 'no-store' },
  });
  if (cookie === 'clear') {
    response.cookies.set(SESSION_COOKIE, '', sessionCookieOptions(0));
  } else if (cookie) {
    response.cookies.set(SESSION_COOKIE, cookie.value, sessionCookieOptions(cookie.maxAge));
  }
  return response;
}

export async function readSession(request: NextRequest): Promise<SessionClaims | null> {
  const token = request.cookies.get(SESSION_COOKIE)?.value;
  if (!token) return null;
  try {
    return await verifySessionToken(token);
  } catch {
    return null;
  }
}

export function publicError(error: unknown): NextResponse {
  if (error instanceof ConfigError) {
    console.error(error.message);
    return json({ error: 'SERVICE UNAVAILABLE.' }, 503);
  }
  console.error(error);
  return json({ error: 'SERVICE UNAVAILABLE.' }, 500);
}
