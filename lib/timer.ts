import { DEFAULT_ACCESS_MINUTES } from './constants';

export type SponsorStatus = 'UNUSED' | 'ACTIVE' | 'EXPIRED';

export type SponsorState = {
  status: SponsorStatus;
  /**
   * Stored remainder. While UNUSED this comes from access_minutes.
   * While revoked it is the frozen remainder. While ACTIVE the live
   * countdown is expiresAt - now, unless a hand-edit of remainingMs
   * moves the deadline.
   */
  remainingMs: number;
  /** Epoch milliseconds, or null when the clock is not running. */
  expiresAt: number | null;
  revoked: boolean;
  activatedAt: number | null;
  /** Configured window length. 7200 = 120 hours. Editable per key. */
  accessMinutes: number;
  /**
   * Last remainingMs the server wrote. A difference means the value was
   * edited by hand (Table Editor) and should be applied on the next read.
   */
  trackedRemainingMs: number;
  /** Last expiresAt the server wrote. Same hand-edit signal as trackedRemainingMs. */
  trackedExpiresAt: number | null;
};

export type TimerEvent = 'ACTIVATED' | 'REVOKED' | 'RESTORED' | 'EXPIRED' | 'UNCHANGED';

export const MS_PER_ACCESS_MINUTE = 60_000;

export function remainingMsFromAccessMinutes(accessMinutes: number): number {
  return accessMinutes * MS_PER_ACCESS_MINUTE;
}

export function stampClock(state: SponsorState): SponsorState {
  return {
    ...state,
    trackedRemainingMs: state.remainingMs,
    trackedExpiresAt: state.expiresAt,
  };
}

export function sameState(left: SponsorState, right: SponsorState): boolean {
  return (
    left.status === right.status &&
    left.remainingMs === right.remainingMs &&
    left.expiresAt === right.expiresAt &&
    left.revoked === right.revoked &&
    left.activatedAt === right.activatedAt &&
    left.accessMinutes === right.accessMinutes &&
    left.trackedRemainingMs === right.trackedRemainingMs &&
    left.trackedExpiresAt === right.trackedExpiresAt
  );
}

export function freshStandby(accessMinutes: number = DEFAULT_ACCESS_MINUTES): SponsorState {
  const remainingMs = remainingMsFromAccessMinutes(accessMinutes);
  return stampClock({
    status: 'UNUSED',
    remainingMs,
    expiresAt: null,
    revoked: false,
    activatedAt: null,
    accessMinutes,
    trackedRemainingMs: remainingMs,
    trackedExpiresAt: null,
  });
}

/**
 * Notice Table Editor edits on a live or paused key.
 * - remaining_ms changed and expires_at did not: deadline becomes now + remaining_ms.
 * - expires_at changed: keep that absolute deadline.
 * Tracked columns are updated so the next heartbeat does not apply the edit again.
 */
function adoptClockEdits(state: SponsorState, now: number): SponsorState {
  if (state.status === 'ACTIVE' && !state.revoked) {
    const remainingEdited = state.remainingMs !== state.trackedRemainingMs;
    const expiresEdited = state.expiresAt !== state.trackedExpiresAt;
    if (remainingEdited && !expiresEdited) {
      if (state.remainingMs <= 0) {
        return stampClock({ ...state, expiresAt: now, remainingMs: 0 });
      }
      return stampClock({ ...state, expiresAt: now + state.remainingMs });
    }
    if (expiresEdited) {
      return stampClock(state);
    }
  }

  if (state.revoked && state.remainingMs !== state.trackedRemainingMs) {
    return stampClock({
      ...state,
      remainingMs: Math.max(0, state.remainingMs),
      expiresAt: null,
    });
  }

  return state;
}

/**
 * Settle a row that was edited by hand or has simply run out of time.
 * Does not start a standby key. A revoked key with a still-running expires_at
 * is frozen. An ACTIVE key with no deadline and time left is resumed.
 */
export function reconcile(input: SponsorState, now: number): { state: SponsorState; event: TimerEvent } {
  const state = adoptClockEdits(input, now);

  if (
    !state.revoked &&
    state.status === 'ACTIVE' &&
    state.expiresAt !== null &&
    state.expiresAt <= now
  ) {
    return {
      event: 'EXPIRED',
      state: stampClock({
        ...state,
        status: 'EXPIRED',
        remainingMs: 0,
        expiresAt: null,
        revoked: false,
      }),
    };
  }

  // Checked "revoked" in the table editor while the deadline was still set.
  if (state.revoked && state.expiresAt !== null && state.status !== 'EXPIRED') {
    const frozen = Math.max(0, state.expiresAt - now);
    if (frozen === 0) {
      return {
        event: 'EXPIRED',
        state: stampClock({
          ...state,
          status: 'EXPIRED',
          remainingMs: 0,
          expiresAt: null,
          revoked: false,
        }),
      };
    }
    return {
      event: 'REVOKED',
      state: stampClock({
        ...state,
        revoked: true,
        remainingMs: frozen,
        expiresAt: null,
      }),
    };
  }

  // Unchecked "revoked" (or cleared expires_at) on a key that still has time.
  if (
    !state.revoked &&
    state.status === 'ACTIVE' &&
    state.expiresAt === null &&
    state.remainingMs > 0
  ) {
    return {
      event: 'RESTORED',
      state: stampClock({
        ...state,
        expiresAt: now + state.remainingMs,
      }),
    };
  }

  if (
    state.status === 'EXPIRED' &&
    (state.revoked || state.expiresAt !== null || state.remainingMs !== 0)
  ) {
    return {
      event: 'EXPIRED',
      state: stampClock({
        ...state,
        status: 'EXPIRED',
        remainingMs: 0,
        expiresAt: null,
        revoked: false,
      }),
    };
  }

  if (state.status === 'UNUSED' && !state.revoked && state.expiresAt !== null) {
    return {
      event: 'UNCHANGED',
      state: stampClock({ ...state, expiresAt: null }),
    };
  }

  return { event: 'UNCHANGED', state };
}

/** First entry. expires_at = now + remaining_ms (the per-key duration, not a fixed 120h). */
export function activateKey(
  state: SponsorState,
  now: number,
): { state: SponsorState; event: 'ACTIVATED' | 'EXPIRED' } {
  if (state.remainingMs <= 0) {
    return {
      event: 'EXPIRED',
      state: stampClock({
        ...state,
        status: 'EXPIRED',
        remainingMs: 0,
        expiresAt: null,
        revoked: false,
      }),
    };
  }
  return {
    event: 'ACTIVATED',
    state: stampClock({
      ...state,
      status: 'ACTIVE',
      revoked: false,
      activatedAt: state.activatedAt ?? now,
      expiresAt: now + state.remainingMs,
    }),
  };
}

/** KILL ACCESS. Freezes the clock, or expires immediately when nothing remains. */
export function killAccess(
  state: SponsorState,
  now: number,
): { state: SponsorState; event: 'REVOKED' | 'EXPIRED' } {
  const current = reconcile(state, now).state;
  if (current.status === 'EXPIRED') {
    return {
      event: 'EXPIRED',
      state: stampClock({
        ...current,
        status: 'EXPIRED',
        remainingMs: 0,
        expiresAt: null,
        revoked: false,
      }),
    };
  }

  if (current.status === 'ACTIVE' && current.expiresAt !== null && !current.revoked) {
    const frozen = Math.max(0, current.expiresAt - now);
    if (frozen === 0) {
      return {
        event: 'EXPIRED',
        state: stampClock({
          ...current,
          status: 'EXPIRED',
          remainingMs: 0,
          expiresAt: null,
          revoked: false,
        }),
      };
    }
    return {
      event: 'REVOKED',
      state: stampClock({
        ...current,
        status: 'ACTIVE',
        revoked: true,
        remainingMs: frozen,
        expiresAt: null,
      }),
    };
  }

  return {
    event: 'REVOKED',
    state: stampClock({
      ...current,
      revoked: true,
      expiresAt: null,
    }),
  };
}

/** RESTORE ACCESS. UNUSED stays on standby. A zero remainder expires for good. */
export function restoreAccess(
  state: SponsorState,
  now: number,
): { state: SponsorState; event: 'RESTORED' | 'EXPIRED' } {
  if (state.status === 'EXPIRED') {
    return {
      event: 'EXPIRED',
      state: stampClock({
        ...state,
        status: 'EXPIRED',
        remainingMs: 0,
        expiresAt: null,
        revoked: false,
      }),
    };
  }

  if (state.remainingMs <= 0) {
    return {
      event: 'EXPIRED',
      state: stampClock({
        ...state,
        revoked: false,
        status: 'EXPIRED',
        remainingMs: 0,
        expiresAt: null,
      }),
    };
  }

  if (state.status === 'UNUSED') {
    return {
      event: 'RESTORED',
      state: stampClock({
        ...state,
        revoked: false,
        expiresAt: null,
      }),
    };
  }

  return {
    event: 'RESTORED',
    state: stampClock({
      ...state,
      status: 'ACTIVE',
      revoked: false,
      expiresAt: now + state.remainingMs,
    }),
  };
}

export function liveRemainingMs(state: SponsorState, now: number): number {
  if (state.status === 'EXPIRED') return 0;
  if (!state.revoked && state.status === 'ACTIVE' && state.expiresAt !== null) {
    return Math.max(0, state.expiresAt - now);
  }
  return Math.max(0, state.remainingMs);
}

export function formatCountdown(ms: number): {
  days: string;
  hours: string;
  minutes: string;
  seconds: string;
} {
  const totalSeconds = Math.max(0, Math.floor(ms / 1000));
  const days = String(Math.floor(totalSeconds / 86400)).padStart(2, '0');
  const hours = String(Math.floor((totalSeconds % 86400) / 3600)).padStart(2, '0');
  const minutes = String(Math.floor((totalSeconds % 3600) / 60)).padStart(2, '0');
  const seconds = String(totalSeconds % 60).padStart(2, '0');
  return { days, hours, minutes, seconds };
}
