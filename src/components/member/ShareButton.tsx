"use client";

import { useState } from "react";
import { Check, Share2 } from "lucide-react";

/**
 * Opens the phone's share sheet (WhatsApp, Messages and so on). Where there isn't one, copies
 * the link instead and says so.
 */
export function ShareButton({
  title,
  text,
  url,
  round = false,
  label = "Share this devotional",
}: {
  title: string;
  text: string;
  url: string;
  round?: boolean;
  label?: string;
}) {
  const [copied, setCopied] = useState(false);

  async function share() {
    const full = new URL(url, window.location.origin).href;
    if (navigator.share) {
      try {
        await navigator.share({ title, text, url: full });
        return;
      } catch (e) {
        // Closing the share sheet is not an error.
        if (e instanceof DOMException && e.name === "AbortError") return;
      }
    }
    try {
      await navigator.clipboard.writeText(`${text}\n${full}`);
      setCopied(true);
      setTimeout(() => setCopied(false), 2500);
    } catch {
      // Nothing more to try: the button simply does nothing.
    }
  }

  const Icon = copied ? Check : Share2;
  if (round) {
    return (
      <button
        type="button"
        onClick={share}
        aria-label={copied ? "Link copied" : "Share"}
        className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-(--soft-2) text-foreground transition-colors hover:bg-(--soft-3)"
      >
        <Icon className="h-5 w-5" aria-hidden />
      </button>
    );
  }
  return (
    <button
      type="button"
      onClick={share}
      className="inline-flex min-h-11 items-center gap-2 rounded-xl bg-(--soft-2) px-5 text-sm font-semibold text-foreground transition-colors hover:bg-(--soft-3)"
    >
      <Icon className="h-4 w-4" aria-hidden />
      <span aria-live="polite">{copied ? "Link copied" : label}</span>
    </button>
  );
}
