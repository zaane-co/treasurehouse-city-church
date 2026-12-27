import Link from "next/link";
import type { ComponentType, ReactNode } from "react";
import { AlertCircle, ArrowLeft, CheckCircle2, Inbox } from "lucide-react";
import { buttonClass, type ButtonVariant } from "@/components/admin/buttons";

export { SubmitButton } from "@/components/admin/SubmitButton";
export { ConfirmButton } from "@/components/admin/ConfirmButton";
export { buttonClass, type ButtonVariant } from "@/components/admin/buttons";

type IconType = ComponentType<{ className?: string }>;

export const inputClass =
  "mt-1.5 w-full rounded-lg border border-border bg-card px-3 py-2.5 text-sm text-foreground outline-none transition placeholder:text-muted/70 focus:border-accent-dark focus:ring-2 focus:ring-accent/60 disabled:bg-surface disabled:text-muted";

export function PageHeader({
  title,
  description,
  action,
  back,
}: {
  title: string;
  description?: ReactNode;
  action?: ReactNode;
  /** A small "← Members" link above the title, for pages inside a section. */
  back?: { href: string; label: string };
}) {
  return (
    <div className="pb-6">
      {back && (
        <Link href={back.href} className="mb-2 inline-flex items-center gap-1 text-sm text-muted hover:text-foreground">
          <ArrowLeft className="h-4 w-4" aria-hidden />
          {back.label}
        </Link>
      )}
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div className="min-w-0">
          <h1 className="text-2xl font-bold text-foreground">{title}</h1>
          {description && <p className="mt-1 text-sm text-muted">{description}</p>}
        </div>
        {action && <div className="flex flex-wrap items-center gap-2">{action}</div>}
      </div>
    </div>
  );
}

export function Flash({ error, notice }: { error?: string; notice?: string }) {
  if (!error && !notice) return null;
  const isError = Boolean(error);
  const Icon = isError ? AlertCircle : CheckCircle2;
  return (
    <p
      role={isError ? "alert" : "status"}
      className={`mb-6 flex items-start gap-2.5 rounded-xl border px-4 py-3 text-sm font-medium ${
        isError ? "border-danger/30 bg-danger/10 text-danger" : "border-success/30 bg-success/10 text-success"
      }`}
    >
      <Icon className="mt-0.5 h-4 w-4 shrink-0" aria-hidden />
      <span>{error ?? notice}</span>
    </p>
  );
}

export function Card({
  title,
  description,
  children,
  action,
  className = "",
  flush = false,
}: {
  title?: string;
  description?: ReactNode;
  children: ReactNode;
  action?: ReactNode;
  className?: string;
  /** No inner padding, for lists and tables that run edge to edge. */
  flush?: boolean;
}) {
  return (
    <section className={`overflow-hidden rounded-xl border border-border bg-card ${className}`}>
      {title && (
        <div className="flex flex-wrap items-start justify-between gap-3 border-b border-border px-5 py-4">
          <div className="min-w-0">
            <h2 className="font-semibold text-foreground">{title}</h2>
            {description && <p className="mt-0.5 text-sm text-muted">{description}</p>}
          </div>
          {action}
        </div>
      )}
      <div className={flush ? "" : "p-5"}>{children}</div>
    </section>
  );
}

export function StatCard({
  label,
  value,
  hint,
  icon: Icon,
}: {
  label: string;
  value: string | number;
  hint?: ReactNode;
  icon?: IconType;
}) {
  return (
    <div className="rounded-xl border border-border bg-card p-5">
      <div className="flex items-center justify-between gap-3">
        <p className="text-sm font-medium text-muted">{label}</p>
        {Icon && (
          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-accent/50 text-accent-ink">
            <Icon className="h-[18px] w-[18px]" />
          </span>
        )}
      </div>
      <p className="mt-3 break-words text-3xl font-bold tracking-tight text-foreground">
        {typeof value === "number" ? value.toLocaleString("en-GB") : value}
      </p>
      {hint && <div className="mt-1.5 text-xs text-muted">{hint}</div>}
    </div>
  );
}

function Label({ label, required, hint }: { label: string; required?: boolean; hint?: string }) {
  return (
    <>
      {label}
      {required && <span className="text-danger"> *</span>}
      {hint && <span className="font-normal text-muted"> {hint}</span>}
    </>
  );
}

export function Field({
  label,
  name,
  type = "text",
  required,
  defaultValue,
  placeholder,
  step,
  hint,
  autoComplete,
}: {
  label: string;
  name: string;
  type?: string;
  required?: boolean;
  defaultValue?: string | number;
  placeholder?: string;
  step?: string;
  /** Short note after the label, such as "(optional)". */
  hint?: string;
  autoComplete?: string;
}) {
  return (
    <label className="block text-sm font-medium text-foreground">
      <Label label={label} required={required} hint={hint} />
      <input
        name={name}
        type={type}
        required={required}
        defaultValue={defaultValue}
        placeholder={placeholder}
        step={step}
        autoComplete={autoComplete}
        className={inputClass}
      />
    </label>
  );
}

export function SelectField({
  label,
  name,
  options,
  required,
  defaultValue,
  placeholder,
  hint,
}: {
  label: string;
  name: string;
  options: { value: string; label: string }[];
  required?: boolean;
  defaultValue?: string;
  placeholder?: string;
  hint?: string;
}) {
  return (
    <label className="block text-sm font-medium text-foreground">
      <Label label={label} required={required} hint={hint} />
      <select name={name} required={required} defaultValue={defaultValue ?? ""} className={inputClass}>
        {placeholder !== undefined && <option value="">{placeholder}</option>}
        {options.map((o) => (
          <option key={o.value} value={o.value}>
            {o.label}
          </option>
        ))}
      </select>
    </label>
  );
}

export function TextAreaField({
  label,
  name,
  rows = 4,
  required,
  defaultValue,
  placeholder,
  hint,
}: {
  label: string;
  name: string;
  rows?: number;
  required?: boolean;
  defaultValue?: string;
  placeholder?: string;
  hint?: string;
}) {
  return (
    <label className="block text-sm font-medium text-foreground">
      <Label label={label} required={required} hint={hint} />
      <textarea
        name={name}
        rows={rows}
        required={required}
        defaultValue={defaultValue}
        placeholder={placeholder}
        className={inputClass}
      />
    </label>
  );
}

export function LinkButton({
  href,
  children,
  variant = "primary",
  size = "md",
}: {
  href: string;
  children: ReactNode;
  variant?: ButtonVariant;
  size?: "sm" | "md";
}) {
  return (
    <Link href={href} className={buttonClass(variant, size)}>
      {children}
    </Link>
  );
}

const badgeTone = {
  neutral: { pill: "bg-surface text-muted", dot: "bg-muted" },
  success: { pill: "bg-success/10 text-success", dot: "bg-success" },
  warning: { pill: "bg-warning/10 text-[#8a5a10]", dot: "bg-warning" },
  danger: { pill: "bg-danger/10 text-danger", dot: "bg-danger" },
  accent: { pill: "bg-orange/10 text-accent-ink", dot: "bg-orange" },
} as const;

export function Badge({
  tone = "neutral",
  children,
}: {
  tone?: keyof typeof badgeTone;
  children: ReactNode;
}) {
  const t = badgeTone[tone] ?? badgeTone.neutral;
  return (
    <span className={`inline-flex shrink-0 items-center gap-1.5 rounded-full px-2.5 py-0.5 text-xs font-semibold capitalize ${t.pill}`}>
      <span className={`h-1.5 w-1.5 rounded-full ${t.dot}`} aria-hidden />
      {children}
    </span>
  );
}

export function EmptyState({
  icon: Icon = Inbox,
  title,
  text,
  action,
}: {
  icon?: IconType;
  title?: string;
  text: string;
  action?: ReactNode;
}) {
  return (
    <div className="flex flex-col items-center justify-center gap-3 px-6 py-12 text-center">
      <span className="flex h-11 w-11 items-center justify-center rounded-full bg-surface text-muted">
        <Icon className="h-5 w-5" />
      </span>
      <div>
        {title && <p className="font-semibold text-foreground">{title}</p>}
        <p className={`text-sm text-muted ${title ? "mt-1" : ""}`}>{text}</p>
      </div>
      {action}
    </div>
  );
}

export function Table({
  head,
  children,
  empty,
  emptyIcon,
}: {
  head: string[];
  children: ReactNode;
  empty?: string;
  emptyIcon?: IconType;
}) {
  const hasRows = Array.isArray(children) ? children.length > 0 : Boolean(children);
  return (
    <div className="overflow-hidden rounded-xl border border-border bg-card">
      <div className="overflow-x-auto">
        <table className="w-full text-left text-sm">
          <thead className="border-b border-border bg-surface/60 text-xs uppercase tracking-wide text-muted">
            <tr>
              {head.map((h) => (
                <th key={h} className="whitespace-nowrap px-5 py-3 font-semibold">
                  {h}
                </th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y divide-border">{children}</tbody>
        </table>
      </div>
      {!hasRows && <EmptyState icon={emptyIcon} text={empty ?? "Nothing here yet."} />}
    </div>
  );
}

export const td = "px-5 py-3 text-foreground";
