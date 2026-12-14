function detectOs(ua: string): string {
  if (/iPhone|iPad|iPod/i.test(ua)) return 'IOS';
  if (/Android/i.test(ua)) return 'ANDROID';
  if (/Mac OS X|Macintosh/i.test(ua)) return 'MACOS';
  if (/Windows/i.test(ua)) return 'WINDOWS';
  if (/CrOS/i.test(ua)) return 'CHROMEOS';
  if (/Linux/i.test(ua)) return 'LINUX';
  return 'UNKNOWN';
}

function detectBrowser(ua: string): string {
  if (/Edg\/|EdgiOS|Edge\//i.test(ua)) return 'EDGE';
  if (/OPR\/|Opera/i.test(ua)) return 'OPERA';
  if (/Firefox\/|FxiOS/i.test(ua)) return 'FIREFOX';
  if (/Chrome\/|CriOS/i.test(ua)) return 'CHROME';
  if (/Safari/i.test(ua)) return 'SAFARI';
  return 'UNKNOWN';
}

/** `MACOS // SAFARI` style summary. Windows 10 and 11 share one UA token. */
export function parseDevice(userAgent: string | null | undefined): string {
  const ua = userAgent?.trim() ?? '';
  if (!ua) return 'UNKNOWN // UNKNOWN';
  return `${detectOs(ua)} // ${detectBrowser(ua)}`;
}
