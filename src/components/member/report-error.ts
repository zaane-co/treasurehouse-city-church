/**
 * Sends a short, anonymous error report to the server log (0.23 error reporting). It carries the
 * screen, the error's name and digest, and a trimmed message: no form data or personal details.
 * Best effort: a report that can't be sent is dropped.
 */
export function reportClientError(error: Error & { digest?: string }, where: string) {
  try {
    const body = JSON.stringify({
      where,
      path: window.location.pathname,
      name: error.name,
      message: String(error.message ?? "").slice(0, 300),
      digest: error.digest,
      online: navigator.onLine,
    });
    if (navigator.sendBeacon?.("/api/client-errors", new Blob([body], { type: "application/json" }))) return;
    void fetch("/api/client-errors", { method: "POST", body, headers: { "Content-Type": "application/json" }, keepalive: true }).catch(
      () => {},
    );
  } catch {
    // Reporting must never break the error screen.
  }
}
