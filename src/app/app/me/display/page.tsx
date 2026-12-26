import type { Metadata } from "next";
import Link from "next/link";
import { ArrowLeft, Check, Monitor, Moon, Sun, type LucideIcon } from "lucide-react";
import { ScreenTitle } from "@/components/member/ui";
import { textSizeLabels, textSizePx, textSizes, themeLabels, themes, type Theme } from "@/lib/member-prefs";
import { readPreferences } from "../../preferences";
import { setShowStreak, setTextSize, setTheme } from "./actions";

export const metadata: Metadata = { title: "Display" };

const themeIcons: Record<Theme, LucideIcon> = { system: Monitor, light: Sun, dark: Moon };

export default async function DisplayPage() {
  const prefs = await readPreferences();

  return (
    <>
      <Link href="/app/me" className="mb-3 inline-flex min-h-10 items-center gap-1 text-sm text-muted hover:text-foreground">
        <ArrowLeft className="h-4 w-4" aria-hidden />
        Me
      </Link>
      <ScreenTitle title="Display" subtitle="Saved on this phone." />

      <section aria-labelledby="text-size" className="rounded-2xl border border-border bg-card p-4">
        <h2 id="text-size" className="font-semibold text-foreground">
          Text size
        </h2>
        <p className="mt-0.5 text-sm text-muted">Changes the size of all text in the app.</p>
        <ul className="mt-4 space-y-2">
          {textSizes.map((size) => {
            const selected = prefs.textSize === size;
            return (
              <li key={size}>
                <form action={setTextSize}>
                  <input type="hidden" name="size" value={size} />
                  <button
                    type="submit"
                    aria-pressed={selected}
                    className={`flex min-h-14 w-full items-center gap-3 rounded-xl border px-4 text-left ${
                      selected ? "border-accent-dark bg-accent/30" : "border-border hover:bg-surface"
                    }`}
                  >
                    {/* Each option previews its own size, in pixels so it stays fixed while the setting changes. */}
                    <span className="min-w-0 flex-1 font-medium text-foreground" style={{ fontSize: `${textSizePx[size]}px` }}>
                      {textSizeLabels[size]}
                    </span>
                    {selected && <Check className="h-5 w-5 shrink-0 text-accent-ink" aria-hidden />}
                  </button>
                </form>
              </li>
            );
          })}
        </ul>
      </section>

      <section aria-labelledby="theme" className="mt-4 rounded-2xl border border-border bg-card p-4">
        <h2 id="theme" className="font-semibold text-foreground">
          Theme
        </h2>
        <p className="mt-0.5 text-sm text-muted">Dark mode is easier on the eyes at night.</p>
        <ul className="mt-4 grid grid-cols-3 gap-2">
          {themes.map((theme) => {
            const selected = prefs.theme === theme;
            const Icon = themeIcons[theme];
            return (
              <li key={theme}>
                <form action={setTheme} className="h-full">
                  <input type="hidden" name="theme" value={theme} />
                  <button
                    type="submit"
                    aria-pressed={selected}
                    className={`flex h-full min-h-20 w-full flex-col items-center justify-center gap-1.5 rounded-xl border px-2 py-3 text-center text-sm font-medium ${
                      selected ? "border-accent-dark bg-accent/30 text-foreground" : "border-border text-muted hover:bg-surface"
                    }`}
                  >
                    <Icon className="h-5 w-5" aria-hidden />
                    {themeLabels[theme]}
                  </button>
                </form>
              </li>
            );
          })}
        </ul>
      </section>

      <section aria-labelledby="streak" className="mt-4 rounded-2xl border border-border bg-card p-4">
        <h2 id="streak" className="font-semibold text-foreground">
          Reading streak
        </h2>
        <p className="mt-0.5 text-sm text-muted">How many days in a row you&apos;ve finished a devotional. Only you see it.</p>
        <ul className="mt-4 grid grid-cols-2 gap-2">
          {(["on", "off"] as const).map((show) => {
            const selected = prefs.showStreak === (show === "on");
            return (
              <li key={show}>
                <form action={setShowStreak}>
                  <input type="hidden" name="show" value={show} />
                  <button
                    type="submit"
                    aria-pressed={selected}
                    className={`min-h-12 w-full rounded-xl border px-2 text-sm font-medium ${
                      selected ? "border-accent-dark bg-accent/30 text-foreground" : "border-border text-muted hover:bg-surface"
                    }`}
                  >
                    {show === "on" ? "Show" : "Hide"}
                  </button>
                </form>
              </li>
            );
          })}
        </ul>
      </section>
    </>
  );
}
