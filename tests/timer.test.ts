import assert from 'node:assert/strict';
import test from 'node:test';
import { readFileSync } from 'node:fs';
import { DEFAULT_ACCESS_MINUTES, WINDOW_MS } from '../lib/constants';
import {
  activateKey,
  formatCountdown,
  freshStandby,
  killAccess,
  reconcile,
  remainingMsFromAccessMinutes,
  restoreAccess,
  type SponsorState,
} from '../lib/timer';

const NOW = 1_700_000_000_000;

function active(partial: Partial<SponsorState> = {}): SponsorState {
  const expiresAt = NOW + 3_600_000;
  return {
    status: 'ACTIVE',
    remainingMs: 3_600_000,
    expiresAt,
    revoked: false,
    activatedAt: NOW - 60_000,
    accessMinutes: 7200,
    trackedRemainingMs: 3_600_000,
    trackedExpiresAt: expiresAt,
    ...partial,
  };
}

test('default access minutes are exactly 120 hours', () => {
  assert.equal(DEFAULT_ACCESS_MINUTES, 7200);
  assert.equal(remainingMsFromAccessMinutes(7200), WINDOW_MS);
  assert.equal(WINDOW_MS, 432_000_000);
  assert.equal(remainingMsFromAccessMinutes(2), 120_000);
  assert.equal(remainingMsFromAccessMinutes(1), 60_000);
});

test('countdown formatting keeps seconds for short windows and days for 120h', () => {
  assert.deepEqual(formatCountdown(120_000), { days: '00', hours: '00', minutes: '02', seconds: '00' });
  assert.deepEqual(formatCountdown(90_000), { days: '00', hours: '00', minutes: '01', seconds: '30' });
  assert.deepEqual(formatCountdown(1_500), { days: '00', hours: '00', minutes: '00', seconds: '01' });
  assert.deepEqual(formatCountdown(900), { days: '00', hours: '00', minutes: '00', seconds: '00' });
  assert.deepEqual(formatCountdown(WINDOW_MS), { days: '05', hours: '00', minutes: '00', seconds: '00' });
  assert.deepEqual(formatCountdown(0), { days: '00', hours: '00', minutes: '00', seconds: '00' });
  assert.deepEqual(formatCountdown(-50), { days: '00', hours: '00', minutes: '00', seconds: '00' });
});

test('first activation uses remaining_ms, including a 2-minute key', () => {
  const standby = freshStandby(2);
  assert.equal(standby.status, 'UNUSED');
  assert.equal(standby.remainingMs, 120_000);
  assert.equal(standby.expiresAt, null);
  const activated = activateKey(standby, NOW);
  assert.equal(activated.event, 'ACTIVATED');
  assert.equal(activated.state.status, 'ACTIVE');
  assert.equal(activated.state.expiresAt, NOW + 120_000);
  assert.equal(activated.state.activatedAt, NOW);
  assert.equal(activated.state.trackedExpiresAt, NOW + 120_000);
});

test('default standby still activates for 120 hours', () => {
  const activated = activateKey(freshStandby(), NOW);
  assert.equal(activated.state.expiresAt, NOW + WINDOW_MS);
});

test('kill freezes the remainder and restore resumes it without burning paused time', () => {
  const killed = killAccess(active({ expiresAt: NOW + 3_600_000, trackedExpiresAt: NOW + 3_600_000 }), NOW);
  assert.equal(killed.event, 'REVOKED');
  assert.equal(killed.state.revoked, true);
  assert.equal(killed.state.expiresAt, null);
  assert.equal(killed.state.remainingMs, 3_600_000);
  assert.equal(killed.state.status, 'ACTIVE');

  const later = NOW + 50_000;
  const held = reconcile(killed.state, later);
  assert.equal(held.event, 'UNCHANGED');
  assert.equal(held.state.remainingMs, 3_600_000);

  const restored = restoreAccess(killed.state, later);
  assert.equal(restored.event, 'RESTORED');
  assert.equal(restored.state.revoked, false);
  assert.equal(restored.state.expiresAt, later + 3_600_000);
  assert.equal(restored.state.remainingMs, 3_600_000);
});

test('kill at the exact deadline expires instead of pausing', () => {
  const killed = killAccess(active({ expiresAt: NOW, trackedExpiresAt: NOW, remainingMs: 0 }), NOW);
  assert.equal(killed.event, 'EXPIRED');
  assert.equal(killed.state.status, 'EXPIRED');
  assert.equal(killed.state.revoked, false);
  assert.equal(killed.state.remainingMs, 0);
  assert.equal(killed.state.expiresAt, null);
});

test('kill one millisecond before the deadline pauses with 1ms left', () => {
  const killed = killAccess(
    active({ expiresAt: NOW + 1, trackedExpiresAt: NOW + 1, remainingMs: 1 }),
    NOW,
  );
  assert.equal(killed.event, 'REVOKED');
  assert.equal(killed.state.remainingMs, 1);
  assert.equal(killed.state.revoked, true);
});

test('kill and restore of an UNUSED key stay on standby', () => {
  const standby = freshStandby(2);
  const killed = killAccess(standby, NOW);
  assert.equal(killed.state.status, 'UNUSED');
  assert.equal(killed.state.revoked, true);
  assert.equal(killed.state.remainingMs, 120_000);
  assert.equal(killed.state.expiresAt, null);

  const restored = restoreAccess(killed.state, NOW + 10_000);
  assert.equal(restored.event, 'RESTORED');
  assert.equal(restored.state.status, 'UNUSED');
  assert.equal(restored.state.revoked, false);
  assert.equal(restored.state.expiresAt, null);
  assert.equal(restored.state.remainingMs, 120_000);
});

test('restore with no time left expires permanently', () => {
  const restored = restoreAccess(
    {
      ...active({ remainingMs: 0, expiresAt: null, trackedExpiresAt: null, revoked: true, trackedRemainingMs: 0 }),
    },
    NOW,
  );
  assert.equal(restored.event, 'EXPIRED');
  assert.equal(restored.state.status, 'EXPIRED');
  assert.equal(restored.state.revoked, false);
  assert.equal(restored.state.expiresAt, null);
});

test('restore of an already expired key stays expired', () => {
  const restored = restoreAccess(
    {
      status: 'EXPIRED',
      remainingMs: 0,
      expiresAt: null,
      revoked: false,
      activatedAt: NOW,
      accessMinutes: 2,
      trackedRemainingMs: 0,
      trackedExpiresAt: null,
    },
    NOW,
  );
  assert.equal(restored.event, 'EXPIRED');
  assert.equal(restored.state.status, 'EXPIRED');
});

test('lazy expiry fires only when the deadline has passed and the key is not paused', () => {
  const due = reconcile(active({ expiresAt: NOW - 1, trackedExpiresAt: NOW - 1 }), NOW);
  assert.equal(due.event, 'EXPIRED');
  assert.equal(due.state.remainingMs, 0);
  assert.equal(due.state.expiresAt, null);
  assert.equal(due.state.revoked, false);

  const pending = reconcile(active({ expiresAt: NOW + 1, trackedExpiresAt: NOW + 1 }), NOW);
  assert.equal(pending.event, 'UNCHANGED');
  assert.equal(pending.state.status, 'ACTIVE');
});

test('a hand-edited remaining_ms on an ACTIVE key moves expires_at once, then stays put', () => {
  const edited = active({
    remainingMs: 30_000,
    trackedRemainingMs: 120_000,
    expiresAt: NOW + 120_000,
    trackedExpiresAt: NOW + 120_000,
    accessMinutes: 2,
  });
  const first = reconcile(edited, NOW);
  assert.equal(first.state.expiresAt, NOW + 30_000);
  assert.equal(first.state.trackedRemainingMs, 30_000);
  assert.equal(first.state.trackedExpiresAt, NOW + 30_000);
  assert.equal(first.state.status, 'ACTIVE');

  const second = reconcile(first.state, NOW + 1_000);
  assert.equal(second.event, 'UNCHANGED');
  assert.equal(second.state.expiresAt, NOW + 30_000);
});

test('a hand-edited expires_at on an ACTIVE key is kept on the next read', () => {
  const edited = active({
    expiresAt: NOW + 5_000,
    trackedExpiresAt: NOW + 120_000,
    remainingMs: 120_000,
    trackedRemainingMs: 120_000,
  });
  const first = reconcile(edited, NOW);
  assert.equal(first.state.expiresAt, NOW + 5_000);
  assert.equal(first.state.trackedExpiresAt, NOW + 5_000);

  const second = reconcile(first.state, NOW + 1_000);
  assert.equal(second.event, 'UNCHANGED');
  assert.equal(second.state.expiresAt, NOW + 5_000);
});

test('a hand-edited expires_at in the past expires on the next read', () => {
  const edited = active({
    expiresAt: NOW - 20,
    trackedExpiresAt: NOW + 120_000,
  });
  const result = reconcile(edited, NOW);
  assert.equal(result.event, 'EXPIRED');
  assert.equal(result.state.status, 'EXPIRED');
  assert.equal(result.state.revoked, false);
  assert.equal(result.state.expiresAt, null);
});

test('setting remaining_ms to 0 on an ACTIVE key expires it', () => {
  const edited = active({
    remainingMs: 0,
    trackedRemainingMs: 120_000,
    expiresAt: NOW + 120_000,
    trackedExpiresAt: NOW + 120_000,
  });
  const result = reconcile(edited, NOW);
  assert.equal(result.event, 'EXPIRED');
  assert.equal(result.state.remainingMs, 0);
});

test('checking revoked while expires_at is still set freezes the clock', () => {
  const edited = active({
    revoked: true,
    expiresAt: NOW + 10_000,
    trackedExpiresAt: NOW + 10_000,
    remainingMs: 120_000,
    trackedRemainingMs: 120_000,
  });
  const result = reconcile(edited, NOW);
  assert.equal(result.event, 'REVOKED');
  assert.equal(result.state.revoked, true);
  assert.equal(result.state.remainingMs, 10_000);
  assert.equal(result.state.expiresAt, null);
});

test('clearing revoked and expires_at on an ACTIVE key resumes from remaining_ms', () => {
  const paused = active({
    revoked: false,
    expiresAt: null,
    trackedExpiresAt: null,
    remainingMs: 10_000,
    trackedRemainingMs: 10_000,
  });
  const result = reconcile(paused, NOW);
  assert.equal(result.event, 'RESTORED');
  assert.equal(result.state.expiresAt, NOW + 10_000);
});

test('editing remaining_ms on a revoked key updates the frozen remainder', () => {
  const paused = active({
    revoked: true,
    expiresAt: null,
    trackedExpiresAt: null,
    remainingMs: 15_000,
    trackedRemainingMs: 90_000,
  });
  const result = reconcile(paused, NOW);
  assert.equal(result.state.remainingMs, 15_000);
  assert.equal(result.state.expiresAt, null);
  assert.equal(result.state.trackedRemainingMs, 15_000);
  const again = reconcile(result.state, NOW + 5_000);
  assert.equal(again.state.remainingMs, 15_000);
});

test('migration derives remaining_ms from access_minutes and rejects non-positive durations', () => {
  const sql = readFileSync('supabase/migrations/20261214120000_init.sql', 'utf8');
  assert.match(sql, /access_minutes integer NOT NULL DEFAULT 7200/);
  assert.match(sql, /CHECK \(access_minutes > 0\)/);
  assert.match(sql, /NEW\.remaining_ms := NEW\.access_minutes::bigint \* 60000/);
  assert.match(sql, /NEW\.status = 'UNUSED' AND NEW\.access_minutes IS DISTINCT FROM OLD\.access_minutes/);
  assert.match(sql, /tracked_remaining_ms/);
  assert.match(sql, /tracked_expires_at/);
});
