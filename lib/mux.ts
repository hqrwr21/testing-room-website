import { importPKCS8, SignJWT } from 'jose';
import { PLAYBACK_TTL_SECONDS } from './constants';
import { ConfigError, requiredEnv } from './env';

export type PlaybackGrant = { hlsUrl: string; tokenExpiresInSec: number };

const MUX_ENV_NAMES = ['MUX_PLAYBACK_ID', 'MUX_SIGNING_KEY_ID', 'MUX_SIGNING_PRIVATE_KEY'] as const;

let cachedKey: Promise<CryptoKey> | null = null;
let cachedPem: string | null = null;
let videoTestModeWarned = false;

function envValue(env: NodeJS.ProcessEnv, name: string): string {
  const value = env[name];
  return typeof value === 'string' ? value.trim() : '';
}

/** True when every Mux signing value is present. Blank strings count as unset. */
export function muxConfigured(env: NodeJS.ProcessEnv = process.env): boolean {
  return MUX_ENV_NAMES.every((name) => envValue(env, name) !== '');
}

/**
 * No-video mode. Happens when any Mux variable is unset, or when
 * VIDEO_TEST_MODE=true forces the placeholder even after Mux is configured.
 */
export function isVideoTestMode(env: NodeJS.ProcessEnv = process.env): boolean {
  const flag = envValue(env, 'VIDEO_TEST_MODE').toLowerCase();
  if (flag === 'true' || flag === '1') return true;
  return !muxConfigured(env);
}

export function resetVideoTestModeWarningForTests(): void {
  videoTestModeWarned = false;
}

function warnVideoTestMode(): void {
  if (videoTestModeWarned) return;
  videoTestModeWarned = true;
  console.warn(
    'VIDEO TEST MODE: signed Mux playback is off. Sponsor verify and heartbeat succeed with playback null until MUX_PLAYBACK_ID, MUX_SIGNING_KEY_ID, and MUX_SIGNING_PRIVATE_KEY are set.',
  );
}

/** Signed HLS when Mux is configured. Null in test mode, without throwing. */
export async function resolvePlayback(env: NodeJS.ProcessEnv = process.env): Promise<PlaybackGrant | null> {
  if (isVideoTestMode(env)) {
    warnVideoTestMode();
    return null;
  }
  return signPlayback();
}

function normalizePrivateKey(raw: string): string {
  const trimmed = raw.trim().replace(/\\n/g, '\n');
  if (trimmed.includes('BEGIN')) return trimmed;
  const decoded = Buffer.from(trimmed, 'base64').toString('utf8');
  if (!decoded.includes('BEGIN')) {
    throw new ConfigError('MUX_SIGNING_PRIVATE_KEY must be a PEM or a base64-encoded PEM');
  }
  return decoded;
}

async function signingKey(): Promise<{ key: CryptoKey; keyId: string; playbackId: string }> {
  const playbackId = requiredEnv('MUX_PLAYBACK_ID');
  const keyId = requiredEnv('MUX_SIGNING_KEY_ID');
  const pem = normalizePrivateKey(requiredEnv('MUX_SIGNING_PRIVATE_KEY'));
  if (!cachedKey || cachedPem !== pem) {
    cachedPem = pem;
    cachedKey = importPKCS8(pem, 'RS256');
  }
  return { key: await cachedKey, keyId, playbackId };
}

/** Signed HLS manifest URL. No static MP4 rendition is exposed. */
export async function signPlayback(): Promise<PlaybackGrant> {
  const { key, keyId, playbackId } = await signingKey();
  const token = await new SignJWT({
    sub: playbackId,
    aud: 'v',
  })
    .setProtectedHeader({ alg: 'RS256', kid: keyId, typ: 'JWT' })
    .setExpirationTime(`${PLAYBACK_TTL_SECONDS}s`)
    .sign(key);

  return {
    hlsUrl: `https://stream.mux.com/${playbackId}.m3u8?token=${token}`,
    tokenExpiresInSec: PLAYBACK_TTL_SECONDS,
  };
}
