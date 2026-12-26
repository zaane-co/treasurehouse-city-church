/**
 * Sends one usage event from the member app (roadmap 0.20) to /api/events. Ids and states only,
 * never names or text. It must never slow a page or show an error, so nothing is awaited or
 * reported; the names the database keeps are listed in private.analytics_event_names().
 */
export function track(event: string, props: Record<string, string | number | boolean> = {}) {
  const body = JSON.stringify({ source: "app", events: [{ event, props, at: new Date().toISOString() }] });
  try {
    // Beacons still go out if the person leaves the page straight away.
    if (navigator.sendBeacon?.("/api/events", body)) return;
    void fetch("/api/events", { method: "POST", body, keepalive: true }).catch(() => {});
  } catch {
    // Usage numbers only: losing one is fine.
  }
}
