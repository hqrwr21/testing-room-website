import assert from 'node:assert/strict';
import test from 'node:test';
import { VERIFY_LIMIT, VERIFY_WINDOW_MS } from '../lib/constants';
import { nextAttempt } from '../lib/rate-limit';

test('five attempts in a minute are allowed and the sixth is refused', () => {
  let window: { windowStartMs: number; attempts: number } | null = null;
  const start = 10_000;
  for (let i = 1; i <= VERIFY_LIMIT; i += 1) {
    const next = nextAttempt(window, start + i);
    assert.equal(next.allowed, true);
    assert.equal(next.attempts, i);
    window = next;
  }
  const blocked = nextAttempt(window, start + VERIFY_LIMIT + 1);
  assert.equal(blocked.allowed, false);
  assert.equal(blocked.attempts, VERIFY_LIMIT + 1);
  assert.equal(blocked.windowStartMs, start + 1);
});

test('the window resets after 60 seconds', () => {
  const first = nextAttempt(null, 0);
  const blocked = nextAttempt({ windowStartMs: 0, attempts: 6 }, VERIFY_WINDOW_MS - 1);
  assert.equal(blocked.allowed, false);
  const reset = nextAttempt({ windowStartMs: 0, attempts: 6 }, VERIFY_WINDOW_MS);
  assert.equal(reset.allowed, true);
  assert.equal(reset.attempts, 1);
  assert.equal(reset.windowStartMs, VERIFY_WINDOW_MS);
  assert.equal(first.attempts, 1);
});
