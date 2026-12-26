"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Loader2, Smartphone } from "lucide-react";
import { buttonClass, inputClass } from "@/components/admin/ui";
import { finishAuthenticator, startAuthenticator } from "./actions";

/** Scan the QR code with an authenticator app, then type the first code it shows. */
export function AuthenticatorSetup() {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [step, setStep] = useState<{ factorId: string; qr: string; secret: string } | null>(null);
  const [code, setCode] = useState("");
  const [error, setError] = useState<string | null>(null);

  const begin = () =>
    start(async () => {
      setError(null);
      const result = await startAuthenticator();
      if ("error" in result) setError(result.error);
      else setStep(result);
    });

  const finish = () =>
    start(async () => {
      if (!step) return;
      const result = await finishAuthenticator(step.factorId, code);
      if (!result.ok) setError(result.error ?? "That code didn't work.");
      else {
        setStep(null);
        router.refresh();
      }
    });

  if (!step) {
    return (
      <div className="space-y-3">
        {error && <p className="text-sm text-danger">{error}</p>}
        <button type="button" onClick={begin} disabled={pending} className={buttonClass("primary")}>
          {pending ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden /> : <Smartphone className="h-4 w-4" aria-hidden />}
          Set up an authenticator app
        </button>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <ol className="list-decimal space-y-1 pl-5 text-sm text-muted">
        <li>Open Google Authenticator, Microsoft Authenticator or a similar app.</li>
        <li>Add an account and scan this code.</li>
        <li>Type the 6-digit code the app shows.</li>
      </ol>
      {/* Supabase returns the QR code as an SVG data URL. */}
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={step.qr} alt="QR code for your authenticator app" className="h-48 w-48 rounded-lg border border-border bg-white p-2" />
      <p className="text-xs text-muted">
        Can&apos;t scan? Enter this key in the app: <code className="break-all font-mono text-foreground">{step.secret}</code>
      </p>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          finish();
        }}
        className="flex flex-wrap items-end gap-2"
      >
        <label className="text-sm font-medium text-foreground">
          Code from the app
          <input
            value={code}
            onChange={(e) => setCode(e.target.value)}
            inputMode="numeric"
            autoComplete="one-time-code"
            required
            className={`${inputClass} w-40`}
          />
        </label>
        <button type="submit" disabled={pending} className={buttonClass("primary")}>
          {pending && <Loader2 className="h-4 w-4 animate-spin" aria-hidden />}
          Finish
        </button>
      </form>
      {error && <p className="text-sm text-danger">{error}</p>}
    </div>
  );
}
