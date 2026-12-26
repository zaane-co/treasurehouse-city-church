/** Membership status colours, shared by the member list and the member page. */
export const statusStyle: Record<string, { label: string; pill: string; dot: string }> = {
  active: { label: "Active", pill: "bg-success/10 text-success", dot: "bg-success" },
  visitor: { label: "Visitor", pill: "bg-orange/10 text-accent-ink", dot: "bg-orange" },
  inactive: { label: "Inactive", pill: "bg-warning/10 text-[#8a5a10]", dot: "bg-warning" },
  transferred: { label: "Transferred", pill: "bg-surface text-muted", dot: "bg-muted" },
  deceased: { label: "Deceased", pill: "bg-surface text-muted", dot: "bg-muted" },
};

export function StatusPill({ status }: { status: string }) {
  const s = statusStyle[status] ?? { label: status, pill: "bg-surface text-muted", dot: "bg-muted" };
  return (
    <span className={`inline-flex shrink-0 items-center gap-1.5 rounded-full px-2.5 py-0.5 text-xs font-semibold ${s.pill}`}>
      <span className={`h-1.5 w-1.5 rounded-full ${s.dot}`} aria-hidden />
      {s.label}
    </span>
  );
}
