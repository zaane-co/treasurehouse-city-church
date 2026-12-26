"use client";

import { useActionState, useEffect, useState } from "react";
import { AlertCircle, CheckCircle2, Loader2, Save, Send } from "lucide-react";
import { buttonClass, type ButtonVariant } from "@/components/admin/buttons";
import {
  devotionalLimits,
  formatDay,
  isDay,
  type DevotionalStatus,
  type DevotionalValues,
} from "@/lib/devotionals";
import { saveDevotional, type SaveState } from "./actions";
import { VerseLookup } from "./VerseLookup";

const input =
  "mt-1.5 w-full rounded-lg border border-border bg-card px-3 py-2.5 text-sm text-foreground outline-none transition placeholder:text-muted/70 focus:border-accent-dark focus:ring-2 focus:ring-accent/60 disabled:bg-surface disabled:text-foreground aria-[invalid=true]:border-danger";

type Key = keyof DevotionalValues;

export function DevotionalEditor({
  id,
  updatedAt,
  status,
  initial,
  today,
  canApprove,
  library = false,
}: {
  /** Missing for a new devotional. */
  id?: string;
  updatedAt?: string;
  status: DevotionalStatus;
  initial: DevotionalValues;
  today: string;
  canApprove: boolean;
  /** A library devotional has no date. */
  library?: boolean;
}) {
  const [state, action, pending] = useActionState<SaveState, FormData>(saveDevotional, {});
  // Kept in state so a failed save never clears what was typed.
  const [values, setValues] = useState(initial);
  const errors = state.errors ?? {};
  const locked = status === "approved" && !canApprove;
  const dirty = (Object.keys(initial) as Key[]).some((key) => values[key] !== initial[key]);

  // Asks before the tab is closed or reloaded with unsaved writing.
  useEffect(() => {
    if (!dirty || pending) return;
    const warn = (event: BeforeUnloadEvent) => event.preventDefault();
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [dirty, pending]);

  const props = (key: Key, name: string) => ({
    id: `dv-${name}`,
    name,
    value: values[key],
    onChange: (event: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) =>
      setValues((v) => ({ ...v, [key]: event.target.value })),
    maxLength: key === "date" ? undefined : devotionalLimits[key],
    "aria-invalid": Boolean(errors[key]),
    "aria-describedby": errors[key] ? `dv-${name}-error` : undefined,
    className: input,
  });

  const field = (key: Key, name: string, label: string, control: React.ReactNode, hint?: string) => (
    <div>
      <label htmlFor={`dv-${name}`} className="text-sm font-medium text-foreground">
        {label}
        {hint && <span className="font-normal text-muted"> {hint}</span>}
      </label>
      {control}
      {errors[key] && (
        <p id={`dv-${name}-error`} className="mt-1 text-sm text-danger">
          {errors[key]}
        </p>
      )}
    </div>
  );

  const button = (target: DevotionalStatus, label: string, variant: ButtonVariant, Icon: typeof Save) => (
    <button type="submit" name="intent" value={target} disabled={pending} className={buttonClass(variant)}>
      <Icon className="h-4 w-4" aria-hidden />
      {label}
    </button>
  );

  const live = isDay(values.date) && values.date <= today;

  return (
    <form action={action} noValidate className="overflow-hidden rounded-xl border border-border bg-card">
      {id && <input type="hidden" name="id" value={id} />}
      {updatedAt && <input type="hidden" name="updated_at" value={updatedAt} />}
      {library && <input type="hidden" name="library" value="1" />}

      <fieldset disabled={locked} className="space-y-5 p-5 sm:p-6">
        <legend className="sr-only">Devotional</legend>
        <div className={library ? "" : "grid gap-5 sm:grid-cols-[12rem_1fr]"}>
          {!library && field("date", "date", "Date", <input type="date" {...props("date", "date")} />)}
          {field("topic", "topic", "Topic", <input placeholder="Strength for today" {...props("topic", "topic")} />)}
        </div>

        <div className="grid gap-5 sm:grid-cols-[12rem_1fr]">
          {field(
            "memoryVerseRef",
            "memory_verse_ref",
            "Memory verse",
            <input placeholder="Isaiah 40:31" {...props("memoryVerseRef", "memory_verse_ref")} />,
          )}
          {field(
            "memoryVerseText",
            "memory_verse_text",
            "Words of the verse",
            <>
              <textarea rows={3} {...props("memoryVerseText", "memory_verse_text")} />
              <VerseLookup
                reference={values.memoryVerseRef}
                words={values.memoryVerseText}
                maxLength={devotionalLimits.memoryVerseText}
                disabled={locked}
                onWords={(words) => setValues((v) => ({ ...v, memoryVerseText: words }))}
              />
            </>,
            "(filled in from the reference, or type your own)",
          )}
        </div>

        {field(
          "bibleReading",
          "bible_reading",
          "Bible reading",
          <input placeholder="Isaiah 40:25-31" {...props("bibleReading", "bible_reading")} />,
        )}
        {field(
          "exhortation",
          "exhortation",
          "Exhortation",
          <textarea rows={14} {...props("exhortation", "exhortation")} />,
          "Leave a blank line between paragraphs.",
        )}
        {field(
          "prayerPoint",
          "prayer_point",
          "Prayer point or declaration",
          <textarea rows={4} {...props("prayerPoint", "prayer_point")} />,
        )}
        {field(
          "furtherReading",
          "further_reading",
          "Further reading",
          <input placeholder="Psalm 27; Joshua 1" {...props("furtherReading", "further_reading")} />,
          "(optional, or Bible in one year)",
        )}
      </fieldset>

      {!locked && (
        <div className="border-t border-border bg-surface/60 px-5 py-4 sm:px-6">
          {state.message && (
            <p role="alert" className="mb-3 flex items-start gap-2 text-sm font-medium text-danger">
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden />
              {state.message}
            </p>
          )}
          {/* Pressing Enter in a field uses the first button, so the safest one comes first. */}
          <div className="flex flex-wrap items-center gap-2">
            {status === "approved" ? (
              button("approved", "Save changes", "primary", Save)
            ) : (
              <>
                {status === "draft"
                  ? button("draft", "Save draft", "secondary", Save)
                  : button("review", "Save changes", canApprove ? "secondary" : "primary", Save)}
                {status === "draft" && button("review", "Send for approval", canApprove ? "secondary" : "primary", Send)}
                {status === "review" && !canApprove && button("draft", "Move back to draft", "secondary", Save)}
                {canApprove && button("approved", "Approve", "primary", CheckCircle2)}
              </>
            )}
            {pending && <Loader2 className="h-4 w-4 animate-spin text-muted" aria-label="Saving" />}
          </div>
          {library && canApprove && (
            <p className="mt-3 text-xs text-muted">
              Once approved, it can fill a day that has no devotional. Avoid dates and seasons, since it could be any day.
            </p>
          )}
          {!library && canApprove && isDay(values.date) && (
            <p className="mt-3 text-xs text-muted">
              {status === "approved"
                ? live
                  ? "Members see your changes straight away."
                  : `Members can read it from midnight on ${formatDay(values.date)}.`
                : live
                  ? "Once approved, members can read it straight away."
                  : `Once approved, members can read it from midnight on ${formatDay(values.date)}.`}
            </p>
          )}
        </div>
      )}
    </form>
  );
}
