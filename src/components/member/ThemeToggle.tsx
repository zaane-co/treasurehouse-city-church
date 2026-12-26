"use client";

import { useState, useSyncExternalStore, useTransition } from "react";
import { Moon, Sun } from "lucide-react";
import { setTheme } from "@/app/app/me/display/actions";
import type { Theme } from "@/lib/member-prefs";

const query = "(prefers-color-scheme: dark)";
function subscribe(onChange: () => void) {
  const mql = window.matchMedia(query);
  mql.addEventListener("change", onChange);
  return () => mql.removeEventListener("change", onChange);
}

/**
 * Sun and moon switch: flips between light and dark straight away, then saves the choice
 * (the same setting as Me > Display, where "Same as phone" can be chosen again).
 */
export function ThemeToggle({ theme, variant = "icon" }: { theme: Theme; variant?: "icon" | "row" }) {
  const phoneIsDark = useSyncExternalStore(subscribe, () => window.matchMedia(query).matches, () => false);
  const [chosen, setChosen] = useState<Theme | null>(null);
  const [, start] = useTransition();
  const current = chosen ?? theme;
  const dark = current === "dark" || (current === "system" && phoneIsDark);
  const next: Theme = dark ? "light" : "dark";
  const label = dark ? "Switch to light mode" : "Switch to dark mode";

  function flip() {
    setChosen(next);
    // Recolour at once; the saved setting follows.
    document.querySelectorAll<HTMLElement>(".member-app").forEach((el) => (el.dataset.theme = next));
    const form = new FormData();
    form.set("theme", next);
    start(() => setTheme(form));
  }

  const Icon = dark ? Sun : Moon;

  if (variant === "row") {
    return (
      <button
        type="button"
        onClick={flip}
        className="flex min-h-11 w-full items-center gap-3 rounded-xl px-3.5 text-sm font-medium text-muted transition-colors hover:bg-(--soft-2) hover:text-foreground"
      >
        <Icon className="h-5 w-5" aria-hidden />
        <span className="flex-1 text-left">{dark ? "Light mode" : "Dark mode"}</span>
        <span
          aria-hidden
          className={`relative h-6 w-10 shrink-0 rounded-full transition-colors ${dark ? "bg-navy" : "bg-(--soft-3)"}`}
        >
          <span className={`absolute top-1 h-4 w-4 rounded-full transition-all ${dark ? "left-5 bg-accent" : "left-1 bg-white shadow"}`} />
        </span>
      </button>
    );
  }

  return (
    <button
      type="button"
      onClick={flip}
      aria-label={label}
      title={label}
      className="flex h-10 w-10 items-center justify-center rounded-full bg-(--soft-2) text-foreground transition-colors hover:bg-(--soft-3)"
    >
      <Icon className="h-5 w-5" aria-hidden />
    </button>
  );
}
