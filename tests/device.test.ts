import assert from 'node:assert/strict';
import test from 'node:test';
import { parseDevice } from '../lib/device';

test('parses OS and browser into the ledger format', () => {
  assert.equal(
    parseDevice(
      'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Safari/605.1.15',
    ),
    'MACOS // SAFARI',
  );
  assert.equal(
    parseDevice(
      'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
    ),
    'WINDOWS // CHROME',
  );
  assert.equal(
    parseDevice(
      'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36 Edg/120.0.0.0',
    ),
    'WINDOWS // EDGE',
  );
  assert.equal(
    parseDevice('Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 Chrome/120.0.0.0 Mobile Safari/537.36'),
    'ANDROID // CHROME',
  );
  assert.equal(
    parseDevice(
      'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1',
    ),
    'IOS // SAFARI',
  );
  assert.equal(parseDevice(''), 'UNKNOWN // UNKNOWN');
  assert.equal(parseDevice(null), 'UNKNOWN // UNKNOWN');
});
