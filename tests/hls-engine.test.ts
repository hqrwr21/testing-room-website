import assert from 'node:assert/strict';
import test from 'node:test';
import { chooseHlsEngine } from '../lib/hls-engine';

test('Chrome maybe-HLS still uses hls.js', () => {
  assert.equal(chooseHlsEngine({ hlsJsSupported: true, nativeHls: 'maybe' }), 'hls.js');
  assert.equal(chooseHlsEngine({ hlsJsSupported: true, nativeHls: 'probably' }), 'hls.js');
  assert.equal(chooseHlsEngine({ hlsJsSupported: true, nativeHls: '' }), 'hls.js');
});

test('Safari without hls.js uses native HLS, and other browsers get no engine', () => {
  assert.equal(chooseHlsEngine({ hlsJsSupported: false, nativeHls: 'maybe' }), 'native');
  assert.equal(chooseHlsEngine({ hlsJsSupported: false, nativeHls: '' }), 'none');
});
