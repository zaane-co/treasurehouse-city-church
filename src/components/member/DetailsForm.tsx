"use client";

import { useActionState } from "react";
import { useFormStatus } from "react-dom";
import { CheckCircle2, CloudUpload, Loader2 } from "lucide-react";
import { submitMyDetails, type DetailsFormState } from "@/app/app/me/details/actions";
import { detailsFromForm, lagosToday, validateMemberDetails, type MemberDetails } from "@/lib/member-details";
import { useOfflineQueue } from "./OfflineQueue";

type State = DetailsFormState & { queued?: boolean };

const input =
  "mt-1.5 block h-12 w-full rounded-xl border border-border bg-card px-3.5 text-base text-foreground placeholder:text-muted focus:border-accent-dark focus:outline-none focus:ring-2 focus:ring-accent/60 aria-[invalid=true]:border-danger";

type Key = keyof MemberDetails;

function Save() {
  const { pending } = useFormStatus();
  return (
    <button
      type="submit"
      disabled={pending}
      className="flex min-h-12 w-full items-center justify-center gap-2 rounded-xl bg-navy px-4 text-sm font-semibold text-white disabled:opacity-70"
    >
      {pending && <Loader2 className="h-4 w-4 animate-spin" aria-hidden />}
      {pending ? "Saving" : "Save my details"}
    </button>
  );
}

export function DetailsForm({ initial, email }: { initial: MemberDetails; email: string }) {
  const { enqueue } = useOfflineQueue();

  // Saves straight away when there's a connection. With none, or when the server can't be reached,
  // keeps the details on this phone and sends them later (0.23), and says so.
  const save = async (_prev: State, form: FormData): Promise<State> => {
    const values = detailsFromForm(form);
    const errors = validateMemberDetails(values, lagosToday());
    if (Object.keys(errors).length > 0) return { ok: false, errors, values, message: "Check the highlighted fields." };

    const keepForLater = async (): Promise<State> => {
      await enqueue("my-details", values, { latestWins: true });
      return { ok: true, queued: true, values, message: "Saved on this phone. It will be sent when you're back online." };
    };
    if (!navigator.onLine) return keepForLater();
    try {
      const result = await submitMyDetails(values);
      return !result.ok && result.retryable ? keepForLater() : result;
    } catch {
      return keepForLater();
    }
  };
  const [state, action] = useActionState<State, FormData>(save, { ok: false });
  const v = state.values ?? initial;
  const err = state.errors ?? {};

  const field = (key: Key, name: string, label: string, props: React.InputHTMLAttributes<HTMLInputElement> = {}) => (
    <div>
      <label htmlFor={`d-${name}`} className="text-sm font-medium text-foreground">
        {label}
        {props.required && <span className="text-danger"> *</span>}
      </label>
      <input
        id={`d-${name}`}
        name={name}
        defaultValue={String(v[key] ?? "")}
        aria-invalid={Boolean(err[key])}
        aria-describedby={err[key] ? `d-${name}-error` : undefined}
        className={input}
        {...props}
      />
      {err[key] && (
        <p id={`d-${name}-error`} className="mt-1 text-sm text-danger">
          {err[key]}
        </p>
      )}
    </div>
  );

  return (
    // The key refills the fields after React resets the form on submit.
    <form key={JSON.stringify(v)} action={action} className="space-y-6" noValidate>
      <fieldset className="space-y-4 rounded-2xl border border-border bg-card p-4">
        <legend className="px-1 text-sm font-semibold text-foreground">About you</legend>
        <div className="grid grid-cols-2 gap-3">
          {field("firstName", "first_name", "First name", { required: true, autoComplete: "given-name" })}
          {field("lastName", "last_name", "Last name", { required: true, autoComplete: "family-name" })}
        </div>
        {field("preferredName", "preferred_name", "What we should call you", { placeholder: "Optional" })}
        {field("dateOfBirth", "date_of_birth", "Date of birth", { type: "date", autoComplete: "bday" })}
      </fieldset>

      <fieldset className="space-y-4 rounded-2xl border border-border bg-card p-4">
        <legend className="px-1 text-sm font-semibold text-foreground">Contact</legend>
        <div>
          <p className="text-sm font-medium text-foreground">Email</p>
          <p className="mt-1.5 rounded-xl bg-surface px-3.5 py-3 text-base text-muted">{email}</p>
          <p className="mt-1 text-xs text-muted">This is the email you sign in with.</p>
        </div>
        {field("phone", "phone", "Phone number", { type: "tel", inputMode: "tel", autoComplete: "tel", placeholder: "0803 000 0000" })}
        <label className="flex items-start gap-3 rounded-xl bg-surface p-3.5 text-sm">
          <input type="checkbox" name="email_opt_in" defaultChecked={v.emailOptIn} className="mt-0.5 h-5 w-5 accent-navy" />
          <span>
            <span className="block font-medium text-foreground">Send me church emails</span>
            <span className="block text-xs text-muted">News, events and announcements.</span>
          </span>
        </label>
      </fieldset>

      <fieldset className="space-y-4 rounded-2xl border border-border bg-card p-4">
        <legend className="px-1 text-sm font-semibold text-foreground">Address</legend>
        {field("addressLine1", "address_line_1", "Street address", { autoComplete: "address-line1" })}
        <div className="grid grid-cols-2 gap-3">
          {field("city", "city", "City or area", { autoComplete: "address-level2" })}
          {field("region", "region", "State", { autoComplete: "address-level1" })}
        </div>
        {field("country", "country", "Country", { autoComplete: "country-name" })}
      </fieldset>

      {state.message && (
        <p
          role="status"
          className={`flex items-start gap-2 rounded-xl px-3.5 py-3 text-sm ${
            state.queued ? "bg-accent/40 text-accent-ink" : state.ok ? "bg-success/10 text-success" : "bg-danger/10 text-danger"
          }`}
        >
          {state.ok && !state.queued && <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" aria-hidden />}
          {state.queued && <CloudUpload className="mt-0.5 h-4 w-4 shrink-0" aria-hidden />}
          {state.message}
        </p>
      )}

      <Save />
    </form>
  );
}
