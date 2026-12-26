"use client";

import { useActionState, useEffect, useRef, useState } from "react";
import { CheckCircle2, Loader2, Tablet } from "lucide-react";
import { genderOptions, heardAboutOptions, type Question } from "@/lib/intake";
import { submitIntake, type SubmitState } from "./actions";

const input =
  "mt-1.5 w-full rounded-xl border bg-white px-4 py-3 text-base text-foreground outline-none transition focus:border-accent-dark focus:ring-2 focus:ring-accent/70";

export function IntakeForm({
  slug,
  formType,
  questions,
  kiosk,
}: {
  slug: string;
  formType: string;
  questions: Question[];
  kiosk: boolean;
}) {
  const [state, formAction, pending] = useActionState<SubmitState, FormData>(submitIntake, { status: "idle" });
  // Each new person (and each failed try) gets a fresh form, filled from what was typed if it failed.
  const [round, setRound] = useState(0);
  const [dismissed, setDismissed] = useState<SubmitState | null>(null);
  const started = useRef(0);

  useEffect(() => {
    started.current = Date.now();
  }, [round]);

  const done = state.status === "done" && state !== dismissed;

  // Usher mode: after a moment, clear the thank-you and get ready for the next person.
  useEffect(() => {
    if (!kiosk || !done) return;
    const t = setTimeout(() => nextPerson(), 6000);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [kiosk, done]);

  function nextPerson() {
    setDismissed(state);
    setRound((r) => r + 1);
  }

  if (done && !kiosk) {
    return (
      <div className="rounded-2xl border border-border bg-white p-8 text-center shadow-sm">
        <CheckCircle2 className="mx-auto h-12 w-12 text-success" aria-hidden />
        <h2 className="mt-4 text-2xl font-bold text-foreground">Thank you{state.name ? `, ${state.name}` : ""}!</h2>
        <p className="mt-2 text-muted">We&apos;ve received your details. Someone from the church will be in touch soon.</p>
      </div>
    );
  }

  const v = (key: string) => (state.status === "error" ? state.values?.[key] ?? "" : "");
  const err = (key: string) => (state.status === "error" ? state.errors?.[key] : undefined);
  const border = (key: string) => (err(key) ? "border-danger" : "border-border");

  return (
    <div className="space-y-4">
      {kiosk && (
        <p className="inline-flex items-center gap-1.5 rounded-full bg-navy px-3 py-1 text-xs font-semibold text-white">
          <Tablet className="h-3.5 w-3.5" aria-hidden />
          Usher mode
        </p>
      )}

      {done && kiosk && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-success/30 bg-success/10 p-4">
          <p className="flex items-center gap-2 font-semibold text-success">
            <CheckCircle2 className="h-5 w-5" aria-hidden />
            Saved{state.name ? `: ${state.name}` : ""}. Ready for the next person.
          </p>
          <button
            type="button"
            onClick={nextPerson}
            className="rounded-lg bg-navy px-4 py-2 text-sm font-semibold text-white hover:bg-navy/90"
          >
            Next person
          </button>
        </div>
      )}

      {state.status === "error" && state.message && (
        <p role="alert" className="rounded-xl border border-danger/30 bg-danger/10 px-4 py-3 text-sm font-medium text-danger">
          {state.message}
        </p>
      )}

      <form
        key={`${round}-${state.status === "error" ? JSON.stringify(state.values) : ""}`}
        action={(fd) => {
          fd.set("started", String(started.current));
          formAction(fd);
        }}
        className="space-y-5 rounded-2xl border border-border bg-white p-5 shadow-sm sm:p-7"
        noValidate
      >
        <input type="hidden" name="slug" value={slug} />
        <input type="hidden" name="mode" value={kiosk ? "kiosk" : "link"} />
        {/* Left empty by people; bots tend to fill it. */}
        <div aria-hidden className="absolute -left-[9999px] h-px w-px overflow-hidden">
          <label>
            Company
            <input type="text" name="company" tabIndex={-1} autoComplete="off" defaultValue="" />
          </label>
        </div>

        <div className="grid gap-5 sm:grid-cols-2">
          <TextInput name="first_name" label="First name" required autoComplete="given-name" value={v} err={err} border={border} />
          <TextInput name="last_name" label="Last name" required autoComplete="family-name" value={v} err={err} border={border} />
        </div>

        <div className="grid gap-5 sm:grid-cols-2">
          <TextInput name="phone" label="Phone number" type="tel" inputMode="tel" autoComplete="tel" placeholder="0803 123 4567" value={v} err={err} border={border} />
          <TextInput name="email" label="Email" type="email" inputMode="email" autoComplete="email" value={v} err={err} border={border} />
        </div>
        <p className="-mt-3 text-xs text-muted">A phone number or an email is enough.</p>

        <fieldset>
          <legend className="text-sm font-semibold text-foreground">Gender</legend>
          <div className="mt-2 flex gap-2">
            {genderOptions.map((g) => (
              <label key={g.value} className="flex-1 cursor-pointer">
                <input type="radio" name="gender" value={g.value} defaultChecked={v("gender") === g.value} className="peer sr-only" />
                <span className="block rounded-xl border border-border px-4 py-3 text-center text-base text-foreground transition peer-checked:border-accent-dark peer-checked:bg-accent/40 peer-checked:font-semibold peer-focus-visible:ring-2 peer-focus-visible:ring-accent/70">
                  {g.label}
                </span>
              </label>
            ))}
          </div>
        </fieldset>

        <TextInput name="area" label="Area you live in" placeholder="e.g. Lekki, Ajah, Ikoyi" autoComplete="address-level2" value={v} err={err} border={border} />

        {formType !== "member" && (
          <label className="block text-sm font-semibold text-foreground">
            How did you hear about us?
            <select name="heard_about" defaultValue={v("heard_about")} className={`${input} ${border("heard_about")}`}>
              <option value="">Choose one</option>
              {heardAboutOptions.map((o) => (
                <option key={o} value={o}>
                  {o}
                </option>
              ))}
            </select>
          </label>
        )}

        {questions.map((q) => (
          <QuestionInput key={q.id} q={q} value={v(`q_${q.id}`)} error={err(`q_${q.id}`)} />
        ))}

        <label className="block text-sm font-semibold text-foreground">
          Prayer request <span className="font-normal text-muted">(optional)</span>
          <textarea name="prayer_request" rows={3} maxLength={2000} defaultValue={v("prayer_request")} className={`${input} border-border`} />
        </label>

        <button
          type="submit"
          disabled={pending}
          className="flex w-full items-center justify-center gap-2 rounded-xl bg-navy px-5 py-3.5 text-base font-semibold text-white transition hover:bg-navy/90 disabled:opacity-70"
        >
          {pending && <Loader2 className="h-5 w-5 animate-spin" aria-hidden />}
          {pending ? "Sending…" : "Send"}
        </button>
        <p className="text-center text-xs text-muted">Your details are only seen by the church&apos;s pastoral and admin team.</p>
      </form>
    </div>
  );
}

function TextInput({
  name,
  label,
  type = "text",
  required,
  placeholder,
  autoComplete,
  inputMode,
  value,
  err,
  border,
}: {
  name: string;
  label: string;
  type?: string;
  required?: boolean;
  placeholder?: string;
  autoComplete?: string;
  inputMode?: "tel" | "email" | "text";
  value: (k: string) => string;
  err: (k: string) => string | undefined;
  border: (k: string) => string;
}) {
  const e = err(name);
  return (
    <label className="block text-sm font-semibold text-foreground">
      {label}
      {required && <span className="text-danger"> *</span>}
      <input
        name={name}
        type={type}
        required={required}
        placeholder={placeholder}
        autoComplete={autoComplete}
        inputMode={inputMode}
        defaultValue={value(name)}
        aria-invalid={e ? true : undefined}
        className={`${input} ${border(name)}`}
      />
      {e && <span className="mt-1 block text-xs font-medium text-danger">{e}</span>}
    </label>
  );
}

function QuestionInput({ q, value, error }: { q: Question; value: string; error?: string }) {
  const name = `q_${q.id}`;
  const cls = `${input} ${error ? "border-danger" : "border-border"}`;
  const label = (
    <>
      {q.label}
      {q.required && <span className="text-danger"> *</span>}
    </>
  );
  const note = error && <span className="mt-1 block text-xs font-medium text-danger">{error}</span>;

  if (q.type === "yesno" || q.type === "choice") {
    const options = q.type === "yesno" ? [{ v: "yes", l: "Yes" }, { v: "no", l: "No" }] : q.options.map((o) => ({ v: o, l: o }));
    return (
      <fieldset>
        <legend className="text-sm font-semibold text-foreground">{label}</legend>
        <div className={`mt-2 grid gap-2 ${q.type === "yesno" ? "grid-cols-2" : "sm:grid-cols-2"}`}>
          {options.map((o) => (
            <label key={o.v} className="cursor-pointer">
              <input type="radio" name={name} value={o.v} defaultChecked={value === o.v} className="peer sr-only" />
              <span className="block rounded-xl border border-border px-4 py-3 text-base text-foreground transition peer-checked:border-accent-dark peer-checked:bg-accent/40 peer-checked:font-semibold peer-focus-visible:ring-2 peer-focus-visible:ring-accent/70">
                {o.l}
              </span>
            </label>
          ))}
        </div>
        {note}
      </fieldset>
    );
  }

  return (
    <label className="block text-sm font-semibold text-foreground">
      {label}
      {q.type === "textarea" ? (
        <textarea name={name} rows={3} defaultValue={value} className={cls} />
      ) : (
        <input name={name} type={q.type === "date" ? "date" : "text"} defaultValue={value} className={cls} />
      )}
      {note}
    </label>
  );
}
