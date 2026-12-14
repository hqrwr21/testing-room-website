import assert from 'node:assert/strict';
import test from 'node:test';
import {
  isVideoTestMode,
  muxConfigured,
  resetVideoTestModeWarningForTests,
  resolvePlayback,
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
