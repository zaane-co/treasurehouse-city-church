import type { ReactNode } from "react";
import type { LucideIcon } from "lucide-react";

/** The heading at the top of each member screen. */
export function ScreenTitle({ title, subtitle, action }: { title: string; subtitle?: ReactNode; action?: ReactNode }) {
  return (
    <div className="mb-6 flex items-start justify-between gap-4">
      <div className="min-w-0">
        <h1 className="text-2xl font-semibold text-foreground lg:text-[2rem] lg:leading-tight">{title}</h1>
        {subtitle && <p className="mt-1 text-sm text-muted lg:text-base">{subtitle}</p>}
      </div>
      {action}
    </div>
  );
}

/** A screen or section that isn't built yet: says plainly what will be here. */
export function ComingSoon({ icon: Icon, title, text }: { icon: LucideIcon; title: string; text: string }) {
  return (
    <div className="flex flex-col gap-4 rounded-3xl border border-(--soft-line) bg-(--soft-1) p-5 lg:p-6">
      <div className="flex items-center justify-between">
        <span className="flex h-12 w-12 items-center justify-center rounded-full bg-navy text-accent">
          <Icon className="h-6 w-6" aria-hidden />
        </span>
        <span className="rounded-full bg-accent/50 px-3 py-1 text-xs font-semibold text-accent-ink">Coming soon</span>
      </div>
      <div>
        <p className="text-lg font-semibold text-foreground">{title}</p>
        <p className="mt-1 text-sm text-muted">{text}</p>
      </div>
    </div>
  );
}
