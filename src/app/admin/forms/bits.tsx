import type { FormState } from "@/lib/intake";

const stateStyle: Record<FormState, { label: string; className: string; dot: string }> = {
  open: { label: "Live", className: "bg-success/10 text-success", dot: "bg-success" },
  draft: { label: "Draft", className: "bg-surface text-muted", dot: "bg-muted" },
  closed: { label: "Closed", className: "bg-danger/10 text-danger", dot: "bg-danger" },
};

export function FormStateBadge({ state }: { state: FormState }) {
  const s = stateStyle[state];
  return (
    <span className={`inline-flex shrink-0 items-center gap-1.5 rounded-full px-2.5 py-0.5 text-xs font-semibold ${s.className}`}>
      <span className={`h-1.5 w-1.5 rounded-full ${s.dot}`} aria-hidden />
      {s.label}
    </span>
  );
}

/** A stored UTC time as the value of a datetime-local input in Lagos time (UTC+1). */
export function toLagosLocal(iso: string | null) {
  if (!iso) return "";
  return new Date(new Date(iso).getTime() + 60 * 60 * 1000).toISOString().slice(0, 16);
}
