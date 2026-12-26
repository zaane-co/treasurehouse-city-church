import type { ReactNode } from "react";
import Link from "next/link";
import Image from "next/image";
import { Flash } from "@/components/admin/ui";
import { supabaseConfigured } from "@/lib/auth";
import { site } from "@/lib/site";

const messages: Record<string, string> = {
  "no-access": "This account does not have staff access. Ask a Super Admin to assign you a role. Church members sign in on the member page.",
  "wrong-password": "Wrong email or password.",
  "google-failed": "Google sign in did not finish. Try again, or use your email and password.",
  "no-email": "Enter the email you sign in with.",
  "too-many": "Too many requests. Wait a minute, then try again.",
  expired: "That reset link has expired or was already used. Request a new one below.",
  "too-short": "Use at least 8 characters.",
  mismatch: "The two passwords do not match.",
  sent: "If that email has an account, a reset link is on its way. Check the inbox and the spam folder.",
  "password-updated": "Password updated. Sign in with your new password.",
  "no-name": "Enter your name, so the church can find your member record.",
  "not-verified": "We couldn't check that you're a person. Tick the box and try again.",
  "weak-password": "Choose a stronger password: at least 8 characters, not one that's easy to guess.",
  "signup-failed": "Your account could not be created. Try again in a minute.",
  "email-not-confirmed": "Confirm your email first: open the link we sent you, then sign in.",
  "confirmation-sent": "If that email is waiting to be confirmed, a new link is on its way. Check the spam folder too.",
  "check-email": "Check your email for a link to confirm your account, then sign in. Look in the spam folder too.",
  ended: "You were signed out on this phone, so what it kept for offline use has been removed. Sign in again to carry on.",
};

const lookup = (key?: string) => (key ? (messages[key] ?? key) : undefined);

/** The card every sign-in screen sits in. Staff screens carry a "Staff only" badge. */
export function AuthShell({
  title,
  subtitle,
  error,
  notice,
  staff = false,
  footer,
  children,
}: {
  title: string;
  subtitle: string;
  error?: string;
  notice?: string;
  staff?: boolean;
  footer?: ReactNode;
  children: ReactNode;
}) {
  return (
    <div className="flex min-h-screen items-center justify-center bg-surface px-6 py-12">
      <div className="w-full max-w-sm">
        <Link href="/" className="mb-8 flex justify-center">
          <Image src="/logo-black.png" alt={site.name} width={1755} height={187} priority className="h-7 w-auto" />
        </Link>

        <div className="rounded-2xl border border-border bg-card p-7">
          {staff && (
            <p className="mb-3 inline-block rounded-md bg-navy px-2.5 py-1 text-xs font-semibold text-navy-foreground">
              Staff only
            </p>
          )}
          <h1 className="text-xl font-bold text-foreground">{title}</h1>
          <p className="mt-1 text-sm text-muted">{subtitle}</p>

          <div className="mt-6">
            <Flash error={lookup(error)} notice={lookup(notice)} />
            {!supabaseConfigured && (
              <p className="mb-6 rounded-lg bg-warning px-4 py-3 text-sm font-medium text-white">
                Supabase is not connected yet. Add the keys to .env.local to sign in.
              </p>
            )}
          </div>

          {children}
        </div>

        {footer && <div className="mt-6 text-center text-sm text-muted">{footer}</div>}
      </div>
    </div>
  );
}
