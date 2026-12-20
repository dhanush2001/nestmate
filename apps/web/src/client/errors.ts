/** Best-effort browser error reporting to /api/log (no personal data). */
export function reportError(error: unknown, path?: string) {
  try {
    const e = error as { message?: string; stack?: string };
    const body = JSON.stringify({
      platform: 'web',
      message: String(e?.message ?? error).slice(0, 1000),
      stack: e?.stack?.slice(0, 4000),
      path: path ?? (typeof location !== 'undefined' ? location.pathname : undefined),
      release: '1.0.0',
    });
    if (navigator.sendBeacon) navigator.sendBeacon('/api/log', new Blob([body], { type: 'application/json' }));
    else fetch('/api/log', { method: 'POST', headers: { 'content-type': 'application/json' }, body, keepalive: true }).catch(() => {});
  } catch { /* never throw from the reporter */ }
}

let installed = false;
export function installErrorReporting() {
  if (installed || typeof window === 'undefined') return;
  installed = true;
  window.addEventListener('error', (e) => reportError(e.error ?? e.message));
  window.addEventListener('unhandledrejection', (e) => reportError(e.reason));
}
