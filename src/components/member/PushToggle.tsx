"use client";

import { useEffect, useState, useSyncExternalStore } from "react";
import { BellRing, Info } from "lucide-react";
import { removePushSubscription, savePushSubscription } from "@/lib/notification-actions";
import { base64UrlToBytes, currentSubscription, pushSupport, workerRegistration, type PushSupport } from "@/lib/push-client";
import { isIos, isStandalone } from "./pwa";
import { Switch } from "./Switch";

const noSubscribe = () => () => {};

function readSupport(): PushSupport {
  return pushSupport({
    hasPush: "PushManager" in window && "serviceWorker" in navigator,
    ios: isIos(navigator.userAgent, navigator.maxTouchPoints),
    standalone: isStandalone(),
    permission: "Notification" in window ? Notification.permission : "unavailable",
  });
}

const notes: Record<Exclude<PushSupport, "ready">, string> = {
  "needs-install":
    "On iPhone and iPad, notifications only work once the app is on your home screen. Tap Share, then Add to Home Screen, and open it from there.",
  blocked: "Notifications are blocked for this site. Allow them in your browser's site settings, then come back here.",
  unsupported: "This browser can't show notifications. You'll still find every message in your inbox.",
};

/** Turns push notifications on or off for this phone or browser (roadmap 0.17). */
export function PushToggle({ publicKey }: { publicKey: string | null }) {
  const support = useSyncExternalStore(noSubscribe, readSupport, () => "unsupported" as PushSupport);
  const [on, setOn] = useState<boolean | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let live = true;
    currentSubscription().then((sub) => live && setOn(Boolean(sub)));
    return () => {
      live = false;
    };
  }, []);

  async function turnOn() {
    if (!publicKey) return setError("Notifications aren't set up yet. Please try again later.");
    const permission = await Notification.requestPermission();
    if (permission !== "granted") return setError("Notifications weren't allowed. You can allow them in your browser's site settings.");
    const reg = await workerRegistration();
    if (!reg) return setError("Notifications work in the installed app. Open it from your home screen and try again.");
    const sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: base64UrlToBytes(publicKey) });
    const result = await savePushSubscription(sub.toJSON());
    if (!result.ok) {
      await sub.unsubscribe().catch(() => undefined);
      return setError(result.error);
    }
    setOn(true);
  }

  async function turnOff() {
    const sub = await currentSubscription();
    if (sub) {
      const result = await removePushSubscription(sub.endpoint);
      await sub.unsubscribe().catch(() => undefined);
      if (!result.ok) setError(result.error);
    }
    setOn(false);
  }

  async function change(next: boolean) {
    setBusy(true);
    setError(null);
    try {
      await (next ? turnOn() : turnOff());
    } catch {
      setError(next ? "We couldn't turn on notifications. Please try again." : "We couldn't turn off notifications. Please try again.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="overflow-hidden rounded-3xl border border-(--soft-line) bg-card">
      <div className="flex items-center gap-3 bg-(--soft-1) px-4 py-4">
        <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-navy text-accent">
          <BellRing className="h-5 w-5" aria-hidden />
        </span>
        <div className="min-w-0">
          <p className="font-semibold text-foreground">On this phone</p>
          <p className="text-xs text-muted">Alerts on your lock screen, even when the app is closed.</p>
        </div>
      </div>

      {support === "ready" ? (
        <Switch
          checked={Boolean(on)}
          disabled={busy || on === null}
          onChange={change}
          label={on ? "Notifications are on" : "Turn on notifications"}
          hint={busy ? "One moment…" : undefined}
        />
      ) : (
        <p className="flex gap-2 px-4 py-4 text-sm text-muted">
          <Info className="mt-0.5 h-4 w-4 shrink-0 text-accent-ink" aria-hidden />
          {notes[support]}
        </p>
      )}

      {error && (
        <p role="alert" className="border-t border-(--soft-line) px-4 py-3 text-sm text-danger">
          {error}
        </p>
      )}
    </section>
  );
}
