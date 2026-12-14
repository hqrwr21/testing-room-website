/** Default window: 7200 minutes = 120 hours. Per-key access_minutes overrides this. */
export const DEFAULT_ACCESS_MINUTES = 7200;
export const WINDOW_MS = DEFAULT_ACCESS_MINUTES * 60_000;

/** Admin ledger session lifetime. */
export const ADMIN_SESSION_MS = 2 * 60 * 60 * 1000;
export const ADMIN_SESSION_SECONDS = ADMIN_SESSION_MS / 1000;

/** Mux playback JWT lifetime. Heartbeats refresh it before this elapses. */
export const PLAYBACK_TTL_SECONDS = 900;

/** Sponsor player refreshes the HLS URL once the token is this old. */
export const PLAYBACK_REFRESH_AFTER_MS = 12 * 60 * 1000;

export const VERIFY_LIMIT = 5;
export const VERIFY_WINDOW_MS = 60_000;

export const SESSION_COOKIE = 'tr_session';

export const HEARTBEAT_INTERVAL_MS = 30_000;
export const ADMIN_POLL_INTERVAL_MS = 15_000;
