import { createHash, timingSafeEqual } from 'crypto';
import { requiredEnv } from './env';

export function getClientIp(request: Request): string {
  const forwarded = request.headers.get('x-forwarded-for');
  if (forwarded) {
    const first = forwarded.split(',')[0]?.trim();
    if (first) return first;
  }
  const real = request.headers.get('x-real-ip')?.trim();
  if (real) return real;
  return 'unknown';
}

/** Salted SHA-256. The raw address is never stored. */
export function hashIp(ip: string): string {
  const salt = requiredEnv('IP_HASH_SALT');
  return createHash('sha256').update(`${salt}:${ip}`, 'utf8').digest('hex');
}

/** Hash both sides so the comparison stays constant-time for any length. */
export function constantTimeEqual(left: string, right: string): boolean {
  const a = createHash('sha256').update(left, 'utf8').digest();
  const b = createHash('sha256').update(right, 'utf8').digest();
  return timingSafeEqual(a, b);
}
