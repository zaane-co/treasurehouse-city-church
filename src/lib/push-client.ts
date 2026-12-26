/**
 * Turning push notifications on and off in the browser (roadmap 0.17). The server side is
 * savePushSubscription / removePushSubscription in src/lib/notification-actions.ts.
 */

export type PushSupport =
  /** This browser can't receive push. */
  | "unsupported"
  /** iPhone and iPad only get push once the app is on the home screen. */
  | "needs-install"
  /** The person said no in the browser; only the browser's site settings can undo that. */
  | "blocked"
  | "ready";

/** Works out what to offer, from facts about the browser. Kept apart from `window` so it can be tested. */
export function pushSupport(env: {
  hasPush: boolean;
  ios: boolean;
  standalone: boolean;
  permission: NotificationPermission | "unavailable";
}): PushSupport {
  if (env.ios && !env.standalone) return "needs-install";
  if (!env.hasPush || env.permission === "unavailable") return "unsupported";
  if (env.permission === "denied") return "blocked";
  return "ready";
}

/** The VAPID key arrives as base64url text; the browser wants the raw bytes. */
export function base64UrlToBytes(value: string): Uint8Array<ArrayBuffer> {
  const base64 = value.replace(/-/g, "+").replace(/_/g, "/").padEnd(Math.ceil(value.length / 4) * 4, "=");
  const raw = atob(base64);
  const bytes = new Uint8Array(new ArrayBuffer(raw.length));
  for (let i = 0; i < raw.length; i++) bytes[i] = raw.charCodeAt(i);
  return bytes;
}

/**
 * The service worker, if one is running. It only runs in a production build, so in development
 * this gives up after a moment instead of waiting for ever.
 */
export async function workerRegistration(timeoutMs = 3000): Promise<ServiceWorkerRegistration | null> {
  if (!("serviceWorker" in navigator)) return null;
  const existing = await navigator.serviceWorker.getRegistration();
  if (existing?.active) return existing;
  return Promise.race([
    navigator.serviceWorker.ready,
    new Promise<null>((resolve) => setTimeout(() => resolve(null), timeoutMs)),
  ]);
}

/** This browser's current subscription, or null. */
export async function currentSubscription(): Promise<PushSubscription | null> {
  try {
    const reg = await workerRegistration();
    return (await reg?.pushManager.getSubscription()) ?? null;
  } catch {
    return null;
  }
}

/** The endpoint to forget on sign-out, if this browser has one. Never throws. */
export async function currentEndpoint(): Promise<string | null> {
  return (await currentSubscription())?.endpoint ?? null;
}
