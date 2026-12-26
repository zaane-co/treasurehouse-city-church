/**
 * Turning push on for this phone, shared by the banner (1.2) and Me > Notifications (0.17).
 * Browser only.
 */
import { savePushSubscription } from "@/lib/notification-actions";
import { base64UrlToBytes, pushSupport, workerRegistration, type PushSupport } from "@/lib/push-client";
import { track } from "@/lib/track";
import { isIos, isStandalone } from "./pwa";

export function readPushSupport(): PushSupport {
  return pushSupport({
    hasPush: "PushManager" in window && "serviceWorker" in navigator,
    ios: isIos(navigator.userAgent, navigator.maxTouchPoints),
    standalone: isStandalone(),
    permission: "Notification" in window ? Notification.permission : "unavailable",
  });
}

export type EnableResult = { ok: true } | { ok: false; error: string; blocked?: boolean };

/** Asks the browser, signs this phone up and saves it. Records the answer for usage numbers. */
export async function enablePush(publicKey: string | null): Promise<EnableResult> {
  if (!publicKey) return { ok: false, error: "Notifications aren't set up yet. Please try again later." };
  const before = Notification.permission;
  const permission = await Notification.requestPermission();
  if (permission !== before) track("notifications.permission", { state: permission });
  if (permission === "denied") {
    return { ok: false, blocked: true, error: "Notifications were blocked. You can allow them in your browser's settings." };
  }
  if (permission !== "granted") return { ok: false, error: "Notifications weren't turned on. You can try again any time." };

  const reg = await workerRegistration();
  if (!reg) return { ok: false, error: "Notifications work in the installed app. Open it from your home screen and try again." };
  const sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: base64UrlToBytes(publicKey) });
  const result = await savePushSubscription(sub.toJSON());
  if (!result.ok) {
    await sub.unsubscribe().catch(() => undefined);
    return { ok: false, error: result.error };
  }
  return { ok: true };
}
