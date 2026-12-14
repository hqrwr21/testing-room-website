import { getSql } from './db';
import { nextAttempt } from './rate-limit';

/** DB-backed 5/minute/IP limiter. The decision itself is nextAttempt(). */
export async function allowVerifyAttempt(ipHash: string): Promise<boolean> {
  const sql = getSql();
  return sql.begin(async (tx) => {
    await tx`SELECT pg_advisory_xact_lock(hashtext(${ipHash})::bigint)`;
    const clock = await tx<{ now: Date }[]>`SELECT NOW() AS now`;
    const nowMs = new Date(clock[0]!.now).getTime();
    const rows = await tx<{ window_start: Date; attempts: number }[]>`
      SELECT window_start, attempts FROM auth_rate_limits WHERE ip_hash = ${ipHash}
    `;
    const previous = rows[0]
      ? {
          windowStartMs: new Date(rows[0].window_start).getTime(),
          attempts: Number(rows[0].attempts),
        }
      : null;
    const next = nextAttempt(previous, nowMs);
    if (rows[0]) {
      await tx`
        UPDATE auth_rate_limits
        SET window_start = ${new Date(next.windowStartMs)}, attempts = ${next.attempts}
        WHERE ip_hash = ${ipHash}
      `;
    } else {
      await tx`
        INSERT INTO auth_rate_limits (ip_hash, window_start, attempts)
        VALUES (${ipHash}, ${new Date(next.windowStartMs)}, ${next.attempts})
      `;
    }
    await tx`
      DELETE FROM auth_rate_limits
      WHERE window_start < NOW() - INTERVAL '1 day' AND ip_hash <> ${ipHash}
    `;
    return next.allowed;
  });
}
