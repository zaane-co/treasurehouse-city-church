"use client";

import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { BellRing, PlusSquare, Share, ShieldAlert, X } from "lucide-react";
import { browserFrom, promptState, SNOOZE_DAYS, SNOOZE_KEY, unblockSteps } from "@/lib/notify-prompt";
import { currentSubscription, type PushSupport } from "@/lib/push-client";
import { track } from "@/lib/track";
import { enablePush, readPushSupport } from "./push";

const noSubscribe = () => () => {};

function readSnoozed() {
  try {
    return Number(window.localStorage.getItem(SNOOZE_KEY) ?? 0) > Date.now();
  } catch {
    return false;
  }
}

function Steps({ steps }: { steps: React.ReactNode[] }) {
  return (
    <ol className="mt-3 flex flex-col gap-2 text-sm text-foreground">
      {steps.map((step, i) => (
        <li key={i} className="flex items-start gap-2.5 rounded-xl bg-(--soft-1) px-3 py-2.5">
          <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-accent text-xs font-bold text-accent-foreground">
            {i + 1}
          </span>
          <span className="pt-0.5">{step}</span>
        </li>
      ))}
    </ol>
  );
}

/**
 * The gentle ask to turn on notifications (roadmap 1.2), on Home and the devotional. iPhones are
 * asked to add the app to the home screen first; a refusal gets steps to undo it; "Not now"
 * puts it away for a week; it disappears once this phone is signed up.
 */
export function NotificationPrompt({ publicKey, context }: { publicKey: string | null; context: "home" | "devotional" }) {
  const support = useSyncExternalStore(noSubscribe, readPushSupport, () => "loading" as PushSupport | "loading");
  const snoozedStored = useSyncExternalStore(noSubscribe, readSnoozed, () => false);
  const [snoozed, setSnoozed] = useState(false);
  const [subscribed, setSubscribed] = useState<boolean | null>(null);
  const [blockedNow, setBlockedNow] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const shownLogged = useRef(false);

  useEffect(() => {
    let live = true;
    currentSubscription().then((sub) => live && setSubscribed(Boolean(sub)));
    return () => {
      live = false;
    };
  }, []);

  const state = blockedNow
    ? "blocked"
    : promptState({ support, subscribed: support === "needs-install" ? false : subscribed, snoozed: snoozed || snoozedStored });

  // Count how often the iPhone install ask is seen (0.20), once per screen.
  useEffect(() => {
    if (state === "install-first" && !shownLogged.current) {
      shownLogged.current = true;
      track("install.prompt_shown", { platform: "ios" });
    }
  }, [state]);

  if (state === "hidden" || !publicKey) return null;

  function putAway(answered?: boolean) {
    try {
      window.localStorage.setItem(SNOOZE_KEY, String(Date.now() + SNOOZE_DAYS * 86_400_000));
    } catch {
      // Storage blocked: it still hides for now.
    }
    if (answered !== undefined) track("install.prompt_answered", { accepted: answered });
    setSnoozed(true);
  }

  async function turnOn() {
    setBusy(true);
    setError(null);
    try {
      const result = await enablePush(publicKey);
      if (result.ok) setSubscribed(true);
      else if (result.blocked) setBlockedNow(true);
      else setError(result.error);
    } catch {
      setError("We couldn't turn on notifications. Please try again.");
    } finally {
      setBusy(false);
    }
  }

  const lead =
    context === "devotional" ? "Get tomorrow's devotional the moment it opens." : "Never miss the morning devotional, a live service or church news.";

  return (
    <section className="relative overflow-hidden rounded-3xl border border-accent-dark/40 bg-accent/20 p-5">
      <button
        type="button"
        onClick={() => putAway(state === "install-first" ? false : undefined)}
        aria-label="Not now"
        className="absolute right-2 top-2 flex h-10 w-10 items-center justify-center rounded-full text-muted hover:bg-(--soft-2)"
      >
        <X className="h-4 w-4" aria-hidden />
      </button>

      <div className="flex items-start gap-3 pr-8">
        <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-navy text-accent">
          {state === "blocked" ? <ShieldAlert className="h-5 w-5" aria-hidden /> : <BellRing className="h-5 w-5" aria-hidden />}
        </span>
        <div className="min-w-0">
          <h2 className="font-semibold text-foreground">
            {state === "blocked" ? "Notifications are blocked" : state === "install-first" ? "Add the app to get reminders" : "Turn on notifications"}
          </h2>
          <p className="mt-0.5 text-sm text-muted">
            {state === "blocked"
              ? "To get reminders, allow notifications for this site again:"
              : state === "install-first"
                ? "On iPhone and iPad, notifications only arrive once the app is on your home screen."
                : lead}
          </p>
        </div>
      </div>

      {state === "ask" && (
        <div className="mt-4 flex flex-wrap gap-2">
          <button
            type="button"
            onClick={turnOn}
            disabled={busy}
            className="inline-flex min-h-11 items-center gap-2 rounded-xl bg-navy px-5 text-sm font-semibold text-white disabled:opacity-60"
          >
            <BellRing className="h-4 w-4" aria-hidden /> {busy ? "One moment…" : "Turn on"}
          </button>
          <button
            type="button"
            onClick={() => putAway()}
            className="inline-flex min-h-11 items-center rounded-xl px-4 text-sm font-semibold text-muted hover:bg-(--soft-2)"
          >
            Not now
          </button>
        </div>
      )}

      {state === "install-first" && (
        <>
          <Steps
            steps={[
              <>
                Tap <Share className="mx-0.5 inline h-4 w-4 align-[-3px]" aria-label="Share" /> at the bottom of Safari.
              </>,
              <>
                Choose <PlusSquare className="mx-0.5 inline h-4 w-4 align-[-3px]" aria-hidden /> Add to Home Screen, then Add.
              </>,
              <>Open Treasurehouse from your home screen and turn on notifications.</>,
            ]}
          />
          <button
            type="button"
            onClick={() => putAway(true)}
            className="mt-3 inline-flex min-h-11 items-center rounded-xl bg-navy px-5 text-sm font-semibold text-white"
          >
            Got it
          </button>
        </>
      )}

      {state === "blocked" && <Steps steps={unblockSteps(browserFrom(navigator.userAgent, navigator.maxTouchPoints))} />}

      {error && (
        <p role="alert" className="mt-3 text-sm text-danger">
          {error}
        </p>
      )}
    </section>
  );
}
