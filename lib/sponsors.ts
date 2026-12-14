import { randomUUID } from 'crypto';
import type { Tx } from './db';
import { getSql } from './db';
import { isValidSponsorCode, normalizeSponsorCode } from './keys';
import { signPlayback } from './mux';
import {
  activateKey,
  killAccess,
  reconcile,
  restoreAccess,
  sameState,
  type SponsorState,
  type SponsorStatus,
  type TimerEvent,
} from './timer';

export type SponsorDTO = {
  id: string;
  code: string;
  sponsorName: string;
  status: SponsorStatus;
  remainingMs: number;
  expiresAt: string | null;
  activatedAt: string | null;
  revoked: boolean;
  views: number;
  lastDevice: string;
  accessMinutes: number;
  createdAt: string;
  updatedAt: string;
};

type SponsorRow = {
  id: string;
  code: string;
  sponsor_name: string;
  status: string;
  remaining_ms: string | number;
  expires_at: Date | string | null;
  activated_at: Date | string | null;
  revoked: boolean;
  views: number;
  last_device: string | null;
  current_session_jti: string | null;
  access_minutes: number;
  tracked_remaining_ms: string | number;
  tracked_expires_at: Date | string | null;
  created_at: Date | string;
  updated_at: Date | string;
};

export type AuditEvent =
  | 'ACTIVATED'
  | 'PLAYBACK_START'
  | 'HEARTBEAT'
  | 'REVOKED'
  | 'RESTORED'
  | 'EXPIRED'
  | 'INVALID_ATTEMPT';

function epoch(value: Date | string | null | undefined): number | null {
  if (value === null || value === undefined) return null;
  const ms = value instanceof Date ? value.getTime() : Date.parse(String(value));
  return Number.isNaN(ms) ? null : ms;
}

function iso(ms: number | null): string | null {
  return ms === null ? null : new Date(ms).toISOString();
}

function toState(row: SponsorRow): SponsorState {
  return {
    status: row.status as SponsorStatus,
    remainingMs: Number(row.remaining_ms),
    expiresAt: epoch(row.expires_at),
    revoked: Boolean(row.revoked),
    activatedAt: epoch(row.activated_at),
    accessMinutes: Number(row.access_minutes),
    trackedRemainingMs: Number(row.tracked_remaining_ms),
    trackedExpiresAt: epoch(row.tracked_expires_at),
  };
}

function toDTO(row: SponsorRow, state: SponsorState, updatedAt?: Date | string): SponsorDTO {
  return {
    id: row.id,
    code: row.code,
    sponsorName: row.sponsor_name,
    status: state.status,
    remainingMs: state.remainingMs,
    expiresAt: iso(state.expiresAt),
    activatedAt: iso(state.activatedAt),
    revoked: state.revoked,
    views: Number(row.views),
    lastDevice: row.last_device || '—',
    accessMinutes: state.accessMinutes,
    createdAt: new Date(row.created_at).toISOString(),
    updatedAt: new Date(updatedAt ?? row.updated_at).toISOString(),
  };
}

async function insertAudit(
  tx: Tx,
  entry: {
    sponsorKeyId: string | null;
    eventType: AuditEvent;
    device: string;
    ipHash: string;
  },
) {
  await tx`
    INSERT INTO audit_logs (sponsor_key_id, event_type, device_info, ip_hash)
    VALUES (${entry.sponsorKeyId}, ${entry.eventType}, ${entry.device}, ${entry.ipHash})
  `;
}

async function persist(
  tx: Tx,
  id: string,
  state: SponsorState,
  extras: { views: number; lastDevice: string; jti: string | null },
) {
  await tx`
    UPDATE sponsor_keys SET
      status = ${state.status},
      remaining_ms = ${Math.trunc(state.remainingMs)},
      expires_at = ${state.expiresAt === null ? null : new Date(state.expiresAt)},
      activated_at = ${state.activatedAt === null ? null : new Date(state.activatedAt)},
      revoked = ${state.revoked},
      views = ${extras.views},
      last_device = ${extras.lastDevice},
      current_session_jti = ${extras.jti},
      access_minutes = ${state.accessMinutes},
      tracked_remaining_ms = ${Math.trunc(state.trackedRemainingMs)},
      tracked_expires_at = ${state.trackedExpiresAt === null ? null : new Date(state.trackedExpiresAt)}
    WHERE id = ${id}
  `;
}

function isPg(error: unknown, code: string): boolean {
  return typeof error === 'object' && error !== null && 'code' in error && (error as { code: string }).code === code;
}

export function parseAccessMinutes(value: unknown): number | null | 'invalid' {
  if (value === undefined || value === null || value === '') return null;
  const numeric = typeof value === 'number' ? value : typeof value === 'string' ? Number(value.trim()) : Number.NaN;
  if (!Number.isInteger(numeric) || numeric < 1 || numeric > 5_256_000) return 'invalid';
  return numeric;
}

async function dbNow(tx: Tx): Promise<number> {
  const clock = await tx<{ now: Date }[]>`SELECT NOW() AS now`;
  return new Date(clock[0]!.now).getTime();
}

async function settle(
  tx: Tx,
  row: SponsorRow,
  nowMs: number,
  device: string,
  ipHash: string,
): Promise<{ state: SponsorState; row: SponsorRow; jti: string | null }> {
  const before = toState(row);
  const settled = reconcile(before, nowMs);
  let jti = row.current_session_jti;
  if (!sameState(before, settled.state)) {
    if (settled.event === 'EXPIRED' || settled.event === 'REVOKED') jti = null;
    await persist(tx, row.id, settled.state, {
      views: Number(row.views),
      lastDevice: row.last_device || '—',
      jti,
    });
    if (settled.event === 'EXPIRED' || settled.event === 'REVOKED' || settled.event === 'RESTORED') {
      await insertAudit(tx, {
        sponsorKeyId: row.id,
        eventType: settled.event,
        device,
        ipHash,
      });
    }
  }
  return { state: settled.state, row, jti };
}

export async function recordInvalidAttempt(device: string, ipHash: string): Promise<void> {
  const sql = getSql();
  await sql`
    INSERT INTO audit_logs (sponsor_key_id, event_type, device_info, ip_hash)
    VALUES (NULL, 'INVALID_ATTEMPT', ${device}, ${ipHash})
  `;
}

export type VerifyResult =
  | { type: 'invalid' }
  | { type: 'revoked'; code: string; sponsorName: string }
  | { type: 'expired'; code: string; sponsorName: string }
  | {
      type: 'active';
      isFirstActivation: boolean;
      sponsorId: string;
      code: string;
      sponsorName: string;
      expiresAt: string;
      serverNow: string;
      jti: string;
      playback: { hlsUrl: string; tokenExpiresInSec: number };
    };

export async function verifySponsor(code: string, device: string, ipHash: string): Promise<VerifyResult> {
  const sql = getSql();
  return sql.begin(async (tx) => {
    const found = await tx<SponsorRow[]>`
      SELECT * FROM sponsor_keys WHERE code = ${code} FOR UPDATE
    `;
    const nowMs = await dbNow(tx);
    if (!found[0]) {
      await insertAudit(tx, {
        sponsorKeyId: null,
        eventType: 'INVALID_ATTEMPT',
        device,
        ipHash,
      });
      return { type: 'invalid' };
    }

    const row = found[0];
    const settled = await settle(tx, row, nowMs, device, ipHash);
    let state = settled.state;
    let views = Number(row.views);
    const serverNow = new Date(nowMs).toISOString();

    if (state.revoked) {
      return { type: 'revoked', code: row.code, sponsorName: row.sponsor_name };
    }
    if (state.status === 'EXPIRED') {
      return { type: 'expired', code: row.code, sponsorName: row.sponsor_name };
    }

    const first = state.status === 'UNUSED';
    if (first) {
      const activated = activateKey(state, nowMs);
      if (activated.event === 'EXPIRED') {
        await persist(tx, row.id, activated.state, {
          views,
          lastDevice: device,
          jti: null,
        });
        await insertAudit(tx, {
          sponsorKeyId: row.id,
          eventType: 'EXPIRED',
          device,
          ipHash,
        });
        return { type: 'expired', code: row.code, sponsorName: row.sponsor_name };
      }
      state = activated.state;
    } else if (state.status !== 'ACTIVE' || state.expiresAt === null || state.expiresAt <= nowMs) {
      const expired = reconcile(
        { ...state, status: 'ACTIVE', expiresAt: state.expiresAt ?? nowMs },
        nowMs,
      );
      await persist(tx, row.id, expired.state.status === 'EXPIRED' ? expired.state : state, {
        views,
        lastDevice: device,
        jti: null,
      });
      return { type: 'expired', code: row.code, sponsorName: row.sponsor_name };
    }

    views += 1;
    const jti = randomUUID();
    const playback = await signPlayback();
    await persist(tx, row.id, state, { views, lastDevice: device, jti });
    if (first) {
      await insertAudit(tx, { sponsorKeyId: row.id, eventType: 'ACTIVATED', device, ipHash });
    }
    await insertAudit(tx, { sponsorKeyId: row.id, eventType: 'PLAYBACK_START', device, ipHash });

    return {
      type: 'active',
      isFirstActivation: first,
      sponsorId: row.id,
      code: row.code,
      sponsorName: row.sponsor_name,
      expiresAt: new Date(state.expiresAt!).toISOString(),
      serverNow,
      jti,
      playback,
    };
  });
}

export type HeartbeatResult =
  | { type: 'unauthorized' }
  | { type: 'superseded' }
  | { type: 'revoked'; code: string; sponsorName: string }
  | { type: 'expired'; code: string; sponsorName: string }
  | {
      type: 'active';
      code: string;
      sponsorName: string;
      expiresAt: string;
      serverNow: string;
      playback: { hlsUrl: string; tokenExpiresInSec: number };
    };

export async function heartbeatSponsor(
  sponsorId: string,
  sessionJti: string,
  device: string,
  ipHash: string,
): Promise<HeartbeatResult> {
  const sql = getSql();
  return sql.begin(async (tx) => {
    const found = await tx<SponsorRow[]>`
      SELECT * FROM sponsor_keys WHERE id = ${sponsorId} FOR UPDATE
    `;
    if (!found[0]) return { type: 'unauthorized' };
    const row = found[0];
    const nowMs = await dbNow(tx);
    const settled = await settle(tx, row, nowMs, device, ipHash);
    const state = settled.state;

    if (state.status === 'EXPIRED') {
      return { type: 'expired', code: row.code, sponsorName: row.sponsor_name };
    }
    if (state.revoked) {
      return { type: 'revoked', code: row.code, sponsorName: row.sponsor_name };
    }
    if (state.expiresAt === null) {
      return { type: 'expired', code: row.code, sponsorName: row.sponsor_name };
    }
    if (settled.jti !== sessionJti) {
      return { type: 'superseded' };
    }

    await tx`
      UPDATE sponsor_keys SET last_device = ${device} WHERE id = ${row.id}
    `;
    await insertAudit(tx, {
      sponsorKeyId: row.id,
      eventType: 'HEARTBEAT',
      device,
      ipHash,
    });
    const playback = await signPlayback();
    return {
      type: 'active',
      code: row.code,
      sponsorName: row.sponsor_name,
      expiresAt: new Date(state.expiresAt!).toISOString(),
      serverNow: new Date(nowMs).toISOString(),
      playback,
    };
  });
}

export async function clearSponsorJti(sponsorId: string, jti: string): Promise<void> {
  const sql = getSql();
  await sql`
    UPDATE sponsor_keys
    SET current_session_jti = NULL
    WHERE id = ${sponsorId} AND current_session_jti = ${jti}
  `;
}

export async function listSponsors(device: string, ipHash: string): Promise<{
  serverNow: string;
  sponsors: SponsorDTO[];
}> {
  const sql = getSql();
  return sql.begin(async (tx) => {
    const nowMs = await dbNow(tx);
    const rows = await tx<SponsorRow[]>`
      SELECT * FROM sponsor_keys ORDER BY created_at ASC, code ASC FOR UPDATE
    `;
    const sponsors: SponsorDTO[] = [];
    for (const row of rows) {
      const settled = await settle(tx, row, nowMs, device, ipHash);
      sponsors.push(toDTO(row, settled.state, new Date(nowMs)));
    }
    return { serverNow: new Date(nowMs).toISOString(), sponsors };
  });
}

export type CreateResult =
  | { type: 'bad_name' }
  | { type: 'bad_code' }
  | { type: 'bad_duration' }
  | { type: 'duplicate' }
  | { type: 'ok'; serverNow: string; sponsor: SponsorDTO };

export async function createSponsor(input: {
  sponsorName: string;
  code?: string;
  accessMinutes: number | null;
}): Promise<CreateResult> {
  const name = input.sponsorName.trim();
  if (!name || name.length > 200) return { type: 'bad_name' };

  let code: string | null = null;
  if (input.code !== undefined && input.code.trim() !== '') {
    code = normalizeSponsorCode(input.code);
    if (!isValidSponsorCode(code)) return { type: 'bad_code' };
  }

  const sql = getSql();
  for (let attempt = 0; attempt < 5; attempt += 1) {
    try {
      const rows = await sql<SponsorRow[]>`
        INSERT INTO sponsor_keys (sponsor_name, code, access_minutes)
        VALUES (${name}, ${code}, ${input.accessMinutes})
        RETURNING *
      `;
      const row = rows[0];
      if (!row) return { type: 'duplicate' };
      const nowMs = Date.now();
      return {
        type: 'ok',
        serverNow: new Date(nowMs).toISOString(),
        sponsor: toDTO(row, toState(row)),
      };
    } catch (error) {
      if (isPg(error, '23505')) {
        if (!code && attempt < 4) continue;
        return { type: 'duplicate' };
      }
      if (isPg(error, '23514')) {
        return input.accessMinutes !== null && input.accessMinutes < 1
          ? { type: 'bad_duration' }
          : { type: 'bad_code' };
      }
      throw error;
    }
  }
  return { type: 'duplicate' };
}

export type ToggleResult =
  | { type: 'missing' }
  | { type: 'closed'; serverNow: string; sponsor: SponsorDTO }
  | { type: 'ok'; action: TimerEvent; serverNow: string; sponsor: SponsorDTO };

export async function toggleRevoke(
  rawCode: string,
  action: 'KILL' | 'RESTORE' | 'TOGGLE',
  device: string,
  ipHash: string,
): Promise<ToggleResult> {
  const code = normalizeSponsorCode(rawCode);
  const sql = getSql();
  return sql.begin(async (tx) => {
    const found = await tx<SponsorRow[]>`
      SELECT * FROM sponsor_keys WHERE code = ${code} FOR UPDATE
    `;
    if (!found[0]) return { type: 'missing' };
    const row = found[0];
    const nowMs = await dbNow(tx);
    const settled = await settle(tx, row, nowMs, device, ipHash);
    let state = settled.state;
    let views = Number(row.views);
    const serverNow = new Date(nowMs).toISOString();

    if (state.status === 'EXPIRED') {
      return { type: 'closed', serverNow, sponsor: toDTO(row, state, new Date(nowMs)) };
    }

    const resolved = action === 'TOGGLE' ? (state.revoked ? 'RESTORE' : 'KILL') : action;

    if (resolved === 'KILL') {
      if (state.revoked) {
        return { type: 'ok', action: 'REVOKED', serverNow, sponsor: toDTO(row, state, new Date(nowMs)) };
      }
      const killed = killAccess(state, nowMs);
      await persist(tx, row.id, killed.state, { views, lastDevice: row.last_device || '—', jti: null });
      await insertAudit(tx, {
        sponsorKeyId: row.id,
        eventType: killed.event,
        device,
        ipHash,
      });
      return {
        type: 'ok',
        action: killed.event,
        serverNow,
        sponsor: toDTO(row, killed.state, new Date(nowMs)),
      };
    }

    if (!state.revoked) {
      return { type: 'ok', action: 'RESTORED', serverNow, sponsor: toDTO(row, state, new Date(nowMs)) };
    }
    const restored = restoreAccess(state, nowMs);
    await persist(tx, row.id, restored.state, {
      views,
      lastDevice: row.last_device || '—',
      jti: null,
    });
    await insertAudit(tx, {
      sponsorKeyId: row.id,
      eventType: restored.event,
      device,
      ipHash,
    });
    return {
      type: 'ok',
      action: restored.event,
      serverNow,
      sponsor: toDTO(row, restored.state, new Date(nowMs)),
    };
  });
}

export async function listSponsorLogs(rawCode: string): Promise<{
  code: string;
  sponsorName: string;
  logs: Array<{
    id: string;
    eventType: string;
    deviceInfo: string;
    ipHashPrefix: string;
    createdAt: string;
  }>;
} | null> {
  const code = normalizeSponsorCode(rawCode);
  const sql = getSql();
  const sponsors = await sql<{ id: string; code: string; sponsor_name: string }[]>`
    SELECT id, code, sponsor_name FROM sponsor_keys WHERE code = ${code}
  `;
  if (!sponsors[0]) return null;
  const logs = await sql<
    { id: string; event_type: string; device_info: string | null; ip_hash: string | null; created_at: Date }[]
  >`
    SELECT id, event_type, device_info, ip_hash, created_at
    FROM audit_logs
    WHERE sponsor_key_id = ${sponsors[0].id}
    ORDER BY created_at DESC
    LIMIT 50
  `;
  return {
    code: sponsors[0].code,
    sponsorName: sponsors[0].sponsor_name,
    logs: logs.map((entry) => ({
      id: entry.id,
      eventType: entry.event_type,
      deviceInfo: entry.device_info || '—',
      ipHashPrefix: (entry.ip_hash || '').slice(0, 12),
      createdAt: new Date(entry.created_at).toISOString(),
    })),
  };
}
