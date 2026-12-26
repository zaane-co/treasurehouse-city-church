import type { ReactNode } from "react";
import { CloudOff } from "lucide-react";

/** A calm full-screen message for when the app can't load, with the way forward as children. */
export function ProblemScreen({ title, text, children }: { title: string; text: string; children?: ReactNode }) {
  return (
    <main className="flex min-h-dvh flex-col items-center justify-center bg-surface px-6 text-center">
      <span className="flex h-14 w-14 items-center justify-center rounded-full bg-accent/60 text-accent-ink">
        <CloudOff className="h-7 w-7" aria-hidden />
      </span>
      <h1 className="mt-4 text-xl font-bold text-foreground">{title}</h1>
      <p className="mt-2 max-w-xs text-sm text-muted">{text}</p>
      {children}
    </main>
  );
}
