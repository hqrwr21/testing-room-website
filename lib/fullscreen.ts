export type FullscreenTarget = {
  requestFullscreen?: () => Promise<void>;
  webkitRequestFullscreen?: () => void | Promise<void>;
};

export type FullscreenDocument = {
  fullscreenElement?: Element | null;
  webkitFullscreenElement?: Element | null;
  exitFullscreen?: () => Promise<void>;
  webkitExitFullscreen?: () => void | Promise<void>;
};

/** Standard Fullscreen API, then the WebKit prefix, then a CSS fill of the viewport. */
export async function enterContainerFullscreen(shell: FullscreenTarget): Promise<'native' | 'css'> {
  if (typeof shell.requestFullscreen === 'function') {
    try {
      await shell.requestFullscreen();
      return 'native';
    } catch {
      // iPhone exposes the method and still rejects a plain container.
    }
  }
  if (typeof shell.webkitRequestFullscreen === 'function') {
    try {
      await shell.webkitRequestFullscreen();
      return 'native';
    } catch {
      // Older WebKit rejects non-video elements the same way.
    }
  }
  return 'css';
}

export function nativeFullscreenElement(doc: FullscreenDocument): Element | null {
  return doc.fullscreenElement || doc.webkitFullscreenElement || null;
}

export async function exitNativeFullscreen(doc: FullscreenDocument): Promise<void> {
  try {
    if (typeof doc.exitFullscreen === 'function' && doc.fullscreenElement) {
      await doc.exitFullscreen();
      return;
    }
    if (typeof doc.webkitExitFullscreen === 'function' && doc.webkitFullscreenElement) {
      await doc.webkitExitFullscreen();
    }
  } catch {
    // The CSS fallback is cleared by the caller.
  }
}

export async function lockLandscape(): Promise<void> {
  try {
    const orientation = screen.orientation as ScreenOrientation & {
      lock?: (type: string) => Promise<void>;
    };
    await orientation?.lock?.('landscape');
  } catch {
    // Most phones only allow this from a granted fullscreen gesture.
  }
}

export function unlockOrientation(): void {
  try {
    screen.orientation?.unlock?.();
  } catch {
    // ignore
  }
}
