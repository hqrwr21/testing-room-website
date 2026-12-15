import assert from 'node:assert/strict';
import { generateKeyPairSync } from 'node:crypto';
import { decodeJwt } from 'jose';
import test from 'node:test';
import {
  isVideoTestMode,
  muxConfigured,
  resetVideoTestModeWarningForTests,
  resolvePlayback,
} from '../lib/mux';

const emptyEnv: NodeJS.ProcessEnv = { NODE_ENV: 'test' };
const muxEnv: NodeJS.ProcessEnv = {
  NODE_ENV: 'test',
  MUX_PLAYBACK_ID: 'playback-id',
  MUX_SIGNING_KEY_ID: 'signing-key',
  MUX_SIGNING_PRIVATE_KEY: 'private-key',
};

test('unset Mux vars use video test mode, return null playback, and warn once', async () => {
  assert.equal(muxConfigured(emptyEnv), false);
  assert.equal(isVideoTestMode(emptyEnv), true);
  assert.equal(isVideoTestMode({ ...emptyEnv, MUX_PLAYBACK_ID: 'only-one' }), true);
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
    assert.equal(await resolvePlayback(emptyEnv), null);
    assert.equal(await resolvePlayback({ VIDEO_TEST_MODE: '1', ...muxEnv }), null);
  } finally {
    console.warn = original;
    resetVideoTestModeWarningForTests();
  }
  assert.equal(warnings.length, 1);
  assert.match(warnings[0] ?? '', /VIDEO TEST MODE/);
});

test('DRM playback signs separate video and license tokens for its playback ID', async () => {
  const { privateKey } = generateKeyPairSync('rsa', { modulusLength: 2048 });
  const drmEnv: NodeJS.ProcessEnv = {
    NODE_ENV: 'test',
    MUX_DRM_PLAYBACK_ID: 'drm-playback-id',
    MUX_SIGNING_KEY_ID: 'signing-key',
    MUX_SIGNING_PRIVATE_KEY: privateKey.export({ format: 'pem', type: 'pkcs8' }).toString(),
  };

  assert.equal(muxConfigured(drmEnv), true);
  const grant = await resolvePlayback(drmEnv);
  assert.ok(grant);
  assert.equal(grant.playbackId, 'drm-playback-id');
  assert.ok(grant.drmLicenseToken);

  const playbackToken = new URL(grant.hlsUrl).searchParams.get('token');
  assert.ok(playbackToken);
  assert.equal(decodeJwt(playbackToken).aud, 'v');
  assert.equal(decodeJwt(grant.drmLicenseToken).aud, 'd');
  assert.equal(decodeJwt(grant.drmLicenseToken).sub, 'drm-playback-id');
});

test('signed-only playback does not return a DRM license token', async () => {
  const { privateKey } = generateKeyPairSync('rsa', { modulusLength: 2048 });
  const signedEnv: NodeJS.ProcessEnv = {
    NODE_ENV: 'test',
    MUX_PLAYBACK_ID: 'signed-playback-id',
    MUX_SIGNING_KEY_ID: 'signing-key',
    MUX_SIGNING_PRIVATE_KEY: privateKey.export({ format: 'pem', type: 'pkcs8' }).toString(),
  };

  const grant = await resolvePlayback(signedEnv);
  assert.ok(grant);
  assert.equal(grant.playbackId, 'signed-playback-id');
  assert.equal(grant.drmLicenseToken, null);
});
