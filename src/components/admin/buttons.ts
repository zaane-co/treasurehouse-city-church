/** One set of button styles for every admin page: links styled as buttons use the same classes. */
export type ButtonVariant = "primary" | "secondary" | "danger" | "ghost";

const base =
  "inline-flex items-center justify-center gap-1.5 rounded-lg font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/70 focus-visible:ring-offset-1 disabled:cursor-not-allowed disabled:opacity-60";

const variants: Record<ButtonVariant, string> = {
  primary: "bg-navy text-white hover:bg-navy/90",
  secondary: "border border-border bg-card text-foreground hover:bg-surface",
  danger: "border border-danger/40 bg-card text-danger hover:bg-danger/5",
  ghost: "text-muted hover:bg-surface hover:text-foreground",
};

const sizes = {
  sm: "px-3 py-1.5 text-xs",
  md: "px-4 py-2.5 text-sm",
} as const;

export function buttonClass(variant: ButtonVariant = "primary", size: keyof typeof sizes = "md") {
  return `${base} ${variants[variant]} ${sizes[size]}`;
}
