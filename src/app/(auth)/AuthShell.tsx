import type { ReactNode } from "react";
import Link from "next/link";
import Image from "next/image";
import { Flash } from "@/components/admin/ui";
import { supabaseConfigured } from "@/lib/auth";
import { site } from "@/lib/site";

const messages: Record<string, string> = {
  "no-access": "This account does not have staff access. Ask an admin to assign you a role.",
  "google-failed": "Google sign in did not finish. Try again, or use your email and password.",
  "no-email": "Enter the email you sign in with.",
  "too-many": "Too many reset requests. Wait a minute, then try again.",
  expired: "That reset link has expired or was already used. Request a new one below.",
  "too-short": "Use at least 8 characters.",
  mismatch: "The two passwords do not match.",
  sent: "If that email has a staff account, a reset link is on its way. Check the inbox and the spam folder.",
  "password-updated": "Password updated. Sign in with your new password.",
};

const lookup = (key?: string) => (key ? (messages[key] ?? key) : undefined);

/** The card every staff sign-in screen sits in. */
export function AuthShell({
  title,
  subtitle,
  error,
  notice,
  children,
}: {
  title: string;
  subtitle: string;
  error?: string;
  notice?: string;
  children: ReactNode;
}) {
  return (
    <div className="flex min-h-screen items-center justify-center bg-surface px-6 py-12">
      <div className="w-full max-w-sm">
        <Link href="/" className="mb-8 flex justify-center">
          <Image src="/logo-black.png" alt={site.name} width={1755} height={187} priority className="h-7 w-auto" />
        </Link>

        <div className="rounded-2xl border border-border bg-card p-7">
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
      </div>
    </div>
  );
}
