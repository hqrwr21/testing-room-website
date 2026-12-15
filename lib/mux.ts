import { createPrivateKey } from 'node:crypto';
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

const UNREADABLE_KEY = 'MUX_SIGNING_PRIVATE_KEY could not be parsed as an RSA private key. Use a PEM or base64 PEM in PKCS#1 or PKCS#8 form.';

/** Accept a raw PEM, a base64 PEM, or a PEM whose newlines were escaped as \\n. */
export function normalizePrivateKey(raw: string): string {
  const trimmed = raw.trim().replace(/\\n/g, '\n');
  if (trimmed.includes('BEGIN')) return trimmed;
  const decoded = Buffer.from(trimmed, 'base64').toString('utf8');
  if (!decoded.includes('BEGIN')) {
    throw new ConfigError(UNREADABLE_KEY);
  }
  return decoded;
}

/**
 * Mux dashboard keys are base64 of a PKCS#1 PEM (`BEGIN RSA PRIVATE KEY`).
 * jose's importPKCS8 only accepts PKCS#8, so every accepted form is exported
 * through node:crypto first.
 */
export function toPkcs8Pem(raw: string): string {
  const pem = normalizePrivateKey(raw);
  try {
    const exported = createPrivateKey(pem).export({ type: 'pkcs8', format: 'pem' });
    const pkcs8 = typeof exported === 'string' ? exported : exported.toString('utf8');
    if (!pkcs8.includes('BEGIN PRIVATE KEY')) {
      throw new Error('pkcs8 export was empty');
    }
    return pkcs8;
  } catch (error) {
    if (error instanceof ConfigError) throw error;
    throw new ConfigError(UNREADABLE_KEY);
  }
}

export async function signPlaybackJwt(input: {
  privateKey: string;
  playbackId: string;
  keyId: string;
  expiresInSeconds?: number;
}): Promise<string> {
  let key: CryptoKey;
  try {
    key = await importPKCS8(toPkcs8Pem(input.privateKey), 'RS256');
  } catch (error) {
    if (error instanceof ConfigError) throw error;
    throw new ConfigError(UNREADABLE_KEY);
  }
  return new SignJWT({
    sub: input.playbackId,
    aud: 'v',
  })
    .setProtectedHeader({ alg: 'RS256', kid: input.keyId, typ: 'JWT' })
    .setExpirationTime(`${input.expiresInSeconds ?? PLAYBACK_TTL_SECONDS}s`)
    .sign(key);
}

async function signingKey(): Promise<{ key: CryptoKey; keyId: string; playbackId: string }> {
  const playbackId = requiredEnv('MUX_PLAYBACK_ID');
  const keyId = requiredEnv('MUX_SIGNING_KEY_ID');
  const pkcs8 = toPkcs8Pem(requiredEnv('MUX_SIGNING_PRIVATE_KEY'));
  if (!cachedKey || cachedPem !== pkcs8) {
    cachedPem = pkcs8;
    cachedKey = importPKCS8(pkcs8, 'RS256').catch((error: unknown) => {
      cachedKey = null;
      cachedPem = null;
      if (error instanceof ConfigError) throw error;
      throw new ConfigError(UNREADABLE_KEY);
    });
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
