import { importPKCS8, SignJWT } from 'jose';
import { PLAYBACK_TTL_SECONDS } from './constants';
import { ConfigError, requiredEnv } from './env';

let cachedKey: Promise<CryptoKey> | null = null;
let cachedPem: string | null = null;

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
export async function signPlayback(): Promise<{ hlsUrl: string; tokenExpiresInSec: number }> {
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
