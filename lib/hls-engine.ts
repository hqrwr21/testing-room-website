export type HlsEngine = 'hls.js' | 'native' | 'none';

/**
 * Desktop Chromium reports `canPlayType('application/vnd.apple.mpegurl') === 'maybe'`
 * but cannot decode HLS. Prefer hls.js whenever it can run. Native HLS is only the
 * fallback for Safari, where hls.js is not supported.
 */
export function chooseHlsEngine(input: { hlsJsSupported: boolean; nativeHls: string }): HlsEngine {
  if (input.hlsJsSupported) return 'hls.js';
  if (input.nativeHls === 'probably' || input.nativeHls === 'maybe') return 'native';
  return 'none';
}
