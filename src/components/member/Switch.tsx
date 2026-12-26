"use client";

/** An on/off switch with a label, at least 44px tall for thumbs. */
export function Switch({
  checked,
  onChange,
  label,
  hint,
  disabled,
}: {
  checked: boolean;
  onChange: (next: boolean) => void;
  label: string;
  hint?: string;
  disabled?: boolean;
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      disabled={disabled}
      onClick={() => onChange(!checked)}
      className="flex min-h-14 w-full items-center gap-3 px-4 py-3 text-left disabled:opacity-60"
    >
      <span className="min-w-0 flex-1">
        <span className="block font-medium text-foreground">{label}</span>
        {hint && <span className="block text-xs text-muted">{hint}</span>}
      </span>
      <span
        aria-hidden
        className={`relative h-7 w-12 shrink-0 rounded-full transition-colors ${checked ? "bg-navy" : "bg-(--soft-3)"}`}
      >
        <span
          className={`absolute top-1 h-5 w-5 rounded-full shadow transition-all ${checked ? "left-6 bg-accent" : "left-1 bg-white"}`}
        />
      </span>
    </button>
  );
}
