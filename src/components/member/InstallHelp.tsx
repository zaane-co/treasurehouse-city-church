"use client";

import { useEffect, useState, useSyncExternalStore } from "react";
import { Download, PlusSquare, Share, Smartphone, X } from "lucide-react";
import { track } from "@/lib/track";
import { isIos, isStandalone } from "./pwa";

/** Chrome and Edge's install event; not in TypeScript's DOM types. */
type InstallEvent = Event & { prompt: () => Promise<void>; userChoice: Promise<{ outcome: "accepted" | "dismissed" }> };

type Platform = "server" | "installed" | "ios" | "other";

function readPlatform(): Platform {
  if (isStandalone()) return "installed";
  return isIos(navigator.userAgent, navigator.maxTouchPoints ?? 0) ? "ios" : "other";
}
const subscribe = (onChange: () => void) => {
  const media = window.matchMedia?.("(display-mode: standalone)");
  media?.addEventListener?.("change", onChange);
  window.addEventListener("appinstalled", onChange);
  return () => {
    media?.removeEventListener?.("change", onChange);
    window.removeEventListener("appinstalled", onChange);
  };
};

const DISMISS_KEY = "install-help-dismissed-until";
const DISMISS_DAYS = 14;

/** Whether the banner was put away less than two weeks ago. */
function readPutAway() {
  try {
    return Number(window.localStorage.getItem(DISMISS_KEY) ?? 0) > Date.now();
  } catch {
    return false;
  }
}
const noSubscribe = () => () => {};

/**
 * Helps members put the app on their home screen (roadmap 0.21, P22): a one-tap button where the
 * browser offers one (Android), and Share > Add to Home Screen steps on iPhone. Hidden once installed.
 * "banner" can be put away for two weeks; "card" (on Me) always shows until installed.
 */
/** For usage numbers only. */
const installPlatform = () => (/android/i.test(navigator.userAgent) ? "android" : "desktop");

/** `skipIos`: on Home the notification banner already asks iPhone users to add the app. */
export function InstallHelp({ variant, skipIos = false }: { variant: "banner" | "card"; skipIos?: boolean }) {
  const platform = useSyncExternalStore(subscribe, readPlatform, () => "server" as Platform);
  const [installEvent, setInstallEvent] = useState<InstallEvent | null>(null);
  const [dismissed, setDismissed] = useState(false);
  const putAway = useSyncExternalStore(noSubscribe, readPutAway, () => false);

  useEffect(() => {
    const onPrompt = (e: Event) => {
      e.preventDefault(); // keep the browser's own mini-bar away; we show our button instead
      setInstallEvent(e as InstallEvent);
    };
    const onInstalled = () => track("app.installed", { platform: installPlatform() });
    window.addEventListener("beforeinstallprompt", onPrompt);
    window.addEventListener("appinstalled", onInstalled);
    return () => {
      window.removeEventListener("beforeinstallprompt", onPrompt);
      window.removeEventListener("appinstalled", onInstalled);
    };
  }, []);

  if (platform === "server" || platform === "installed") return null;
  if (skipIos && platform === "ios") return null;
  if (variant === "banner" && (dismissed || putAway)) return null;
  // On browsers with no install button and no known steps, only the Me card explains it.
  if (variant === "banner" && platform === "other" && !installEvent) return null;

  const dismiss = () => {
    try {
      window.localStorage.setItem(DISMISS_KEY, String(Date.now() + DISMISS_DAYS * 86_400_000));
    } catch {
      // Private browsing can block storage: it still hides for now.
    }
    setDismissed(true);
  };

  const install = async () => {
    if (!installEvent) return;
    track("install.prompt_shown", { platform: installPlatform() });
    await installEvent.prompt();
    const choice = await installEvent.userChoice;
    track("install.prompt_answered", { accepted: choice.outcome === "accepted" });
    setInstallEvent(null);
  };

  return (
    <section className="relative rounded-2xl border border-border bg-card p-4">
      {variant === "banner" && (
        <button
          type="button"
          onClick={dismiss}
          aria-label="Not now"
          className="absolute right-2 top-2 flex h-10 w-10 items-center justify-center rounded-full text-muted hover:bg-surface"
        >
          <X className="h-4 w-4" aria-hidden />
        </button>
      )}
      <div className="flex items-start gap-3 pr-8">
        <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-navy text-accent">
          <Smartphone className="h-5 w-5" aria-hidden />
        </span>
        <div className="min-w-0">
          <h2 className="font-semibold text-foreground">Add the app to your home screen</h2>
          <p className="mt-0.5 text-sm text-muted">It opens full screen, like any other app.</p>
        </div>
      </div>

      {installEvent ? (
        <button
          type="button"
          onClick={install}
          className="mt-4 flex min-h-12 w-full items-center justify-center gap-2 rounded-xl bg-navy px-4 text-sm font-semibold text-white"
        >
          <Download className="h-4 w-4" aria-hidden />
          Install app
        </button>
      ) : platform === "ios" ? (
        <ol className="mt-4 space-y-2 text-sm text-foreground">
          <li className="flex items-center gap-2.5 rounded-xl bg-surface px-3 py-2.5">
            <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-accent text-xs font-bold text-accent-foreground">1</span>
            <span>
              Tap <Share className="mx-0.5 inline h-4 w-4 align-[-3px]" aria-label="Share" /> at the bottom of Safari
            </span>
          </li>
          <li className="flex items-center gap-2.5 rounded-xl bg-surface px-3 py-2.5">
            <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-accent text-xs font-bold text-accent-foreground">2</span>
            <span>
              Choose <PlusSquare className="mx-0.5 inline h-4 w-4 align-[-3px]" aria-hidden /> <strong>Add to Home Screen</strong>
            </span>
          </li>
          <li className="flex items-center gap-2.5 rounded-xl bg-surface px-3 py-2.5">
            <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-accent text-xs font-bold text-accent-foreground">3</span>
            <span>
              Tap <strong>Add</strong>, then open the app from your home screen
            </span>
          </li>
        </ol>
      ) : (
        <p className="mt-4 rounded-xl bg-surface px-3 py-2.5 text-sm text-foreground">
          Open your browser&apos;s menu and choose <strong>Install app</strong> or <strong>Add to Home screen</strong>.
        </p>
      )}
    </section>
  );
}
