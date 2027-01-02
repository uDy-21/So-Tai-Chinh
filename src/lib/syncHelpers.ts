export function isPermissionDeniedError(err: unknown): boolean {
  const code = (err as { code?: string } | null)?.code || '';
  return code === 'permission-denied' || code === 'firestore/permission-denied';
}

export function isBrowserOffline(): boolean {
  return typeof navigator !== 'undefined' && !navigator.onLine;
}

export function clearWindowTimer(timerId: number | null): null {
  if (timerId !== null) {
    window.clearTimeout(timerId);
  }
  return null;
}
