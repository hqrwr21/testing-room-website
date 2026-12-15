import assert from 'node:assert/strict';
import { generateKeyPairSync } from 'node:crypto';
import test from 'node:test';
import { decodeProtectedHeader, importSPKI, jwtVerify } from 'jose';
import { ConfigError } from '../lib/env';
import {
  isVideoTestMode,
  muxConfigured,
  resetVideoTestModeWarningForTests,
  resolvePlayback,
  signPlaybackJwt,
  toPkcs8Pem,
} from '../lib/mux';

const muxEnv = {
  MUX_PLAYBACK_ID: 'playback-id',
  MUX_SIGNING_KEY_ID: 'signing-key',
  MUX_SIGNING_PRIVATE_KEY: 'private-key',
};

test('unset Mux vars use video test mode, return null playback, and warn once', async () => {
  assert.equal(muxConfigured({}), false);
  assert.equal(isVideoTestMode({}), true);
  assert.equal(isVideoTestMode({ MUX_PLAYBACK_ID: 'only-one' }), true);
  assert.equal(isVideoTestMode({ ...muxEnv, MUX_SIGNING_PRIVATE_KEY: '   ' }), true);
  assert.equal(muxConfigured(muxEnv), true);
  assert.equal(isVideoTestMode(muxEnv), false);
  assert.equal(isVideoTestMode({ ...muxEnv, VIDEO_TEST_MODE: 'true' }), true);

  resetVideoTestModeWarningForTests();
  const warnings: string[] = [];
  const original = console.warn;
  console.warn = (...args: unknown[]) => {
    warnings.push(args.map(String).join(' '));
  };
  try {
    assert.equal(await resolvePlayback({}), null);
    assert.equal(await resolvePlayback({ VIDEO_TEST_MODE: '1', ...muxEnv }), null);
  } finally {
    console.warn = original;
    resetVideoTestModeWarningForTests();
  }
  assert.equal(warnings.length, 1);
  assert.match(warnings[0] ?? '', /VIDEO TEST MODE/);
});

test('Mux PKCS#1 base64 keys and PKCS#8 keys both produce a valid RS256 token', async () => {
  const { privateKey, publicKey } = generateKeyPairSync('rsa', { modulusLength: 2048 });
  const pkcs1 = privateKey.export({ type: 'pkcs1', format: 'pem' }).toString();
  const pkcs8 = privateKey.export({ type: 'pkcs8', format: 'pem' }).toString();
  assert.match(pkcs1, /BEGIN RSA PRIVATE KEY/);
  assert.match(pkcs8, /BEGIN PRIVATE KEY/);

  const verifier = await importSPKI(publicKey.export({ type: 'spki', format: 'pem' }).toString(), 'RS256');
  const forms = [
    Buffer.from(pkcs1, 'utf8').toString('base64'),
    pkcs8,
    pkcs1.replace(/\n/g, '\\n'),
  ];

  for (const raw of forms) {
    const converted = toPkcs8Pem(raw);
    assert.match(converted, /-----BEGIN PRIVATE KEY-----/);
    assert.equal(converted.includes('BEGIN RSA PRIVATE KEY'), false);
    const token = await signPlaybackJwt({
      privateKey: raw,
      playbackId: 'testPlaybackId',
      keyId: 'testSigningKey',
      expiresInSeconds: 900,
    });
    const header = decodeProtectedHeader(token);
    assert.equal(header.alg, 'RS256');
    assert.equal(header.kid, 'testSigningKey');
    const { payload } = await jwtVerify(token, verifier);
    assert.equal(payload.sub, 'testPlaybackId');
    assert.equal(payload.aud, 'v');
  }

  assert.throws(
    () => toPkcs8Pem('not-a-key'),
    (error: unknown) => error instanceof ConfigError && /could not be parsed/.test(error.message),
  );
});
