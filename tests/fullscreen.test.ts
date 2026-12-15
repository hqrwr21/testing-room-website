import assert from 'node:assert/strict';
import test from 'node:test';
import { enterContainerFullscreen, nativeFullscreenElement } from '../lib/fullscreen';

test('iPhone with no container fullscreen API uses CSS mode', async () => {
  assert.equal(await enterContainerFullscreen({}), 'css');
});

test('requestFullscreen is used when it succeeds', async () => {
  let called = 0;
  const mode = await enterContainerFullscreen({
    requestFullscreen: async () => {
      called += 1;
    },
  });
  assert.equal(mode, 'native');
  assert.equal(called, 1);
});

test('a rejected requestFullscreen falls through to webkit, then CSS', async () => {
  let webkit = 0;
  const viaWebkit = await enterContainerFullscreen({
    requestFullscreen: async () => {
      throw new Error('not allowed');
    },
    webkitRequestFullscreen: () => {
      webkit += 1;
    },
  });
  assert.equal(viaWebkit, 'native');
  assert.equal(webkit, 1);

  const viaCss = await enterContainerFullscreen({
    requestFullscreen: async () => {
      throw new Error('not allowed');
    },
    webkitRequestFullscreen: () => {
      throw new Error('not allowed');
    },
  });
  assert.equal(viaCss, 'css');
});

test('native fullscreen element checks the webkit property too', () => {
  const element = {} as Element;
  assert.equal(nativeFullscreenElement({ fullscreenElement: element }), element);
  assert.equal(nativeFullscreenElement({ webkitFullscreenElement: element }), element);
  assert.equal(nativeFullscreenElement({}), null);
});
