import { VERIFY_LIMIT, VERIFY_WINDOW_MS } from './constants';

export type AttemptWindow = {
  windowStartMs: number;
  attempts: number;
};

/**
 * 5 allowed attempts per IP per 60 seconds. The 6th attempt is refused and
 * still counts, so the window does not reset early. Mirrors the transaction
 * in lib/security.ts (allowVerifyAttempt).
 */
export function nextAttempt(
  previous: AttemptWindow | null,
  nowMs: number,
): AttemptWindow & { allowed: boolean } {
  if (!previous || nowMs - previous.windowStartMs >= VERIFY_WINDOW_MS) {
    return { windowStartMs: nowMs, attempts: 1, allowed: true };
  }
  const attempts = previous.attempts + 1;
  return {
    windowStartMs: previous.windowStartMs,
    attempts,
    allowed: attempts <= VERIFY_LIMIT,
  };
}
