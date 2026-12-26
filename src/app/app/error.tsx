"use client";

import { useEffect } from "react";
import { reportClientError } from "@/components/member/report-error";

// Shown inside the app's frame when a screen fails to load. The tabs stay usable, and the
// error is reported so it can be fixed (0.23). Never sends anyone to the sign-in page.
export default function MemberError({
  error,
  unstable_retry,
}: {
  error: Error & { digest?: string };
  unstable_retry: () => void;
}) {
  useEffect(() => {
    reportClientError(error, "member-screen");
  }, [error]);

  const offline = typeof navigator !== "undefined" && !navigator.onLine;

  return (
    <div className="rounded-2xl border border-border bg-card px-5 py-8 text-center">
      <h1 className="text-lg font-semibold text-foreground">{offline ? "You're offline" : "This screen didn't load"}</h1>
      <p className="mx-auto mt-1 max-w-xs text-sm text-muted">
        {offline
          ? "Check your connection. Anything you saved on this phone will be sent when you're back online."
          : "Something went wrong on our side. Try again in a moment."}
      </p>
      <button
        type="button"
        onClick={() => unstable_retry()}
        className="mt-5 min-h-12 rounded-xl bg-navy px-6 text-sm font-semibold text-white"
      >
        Try again
      </button>
    </div>
  );
}
