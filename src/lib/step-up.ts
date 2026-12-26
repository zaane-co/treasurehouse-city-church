import { cache } from "react";
import { createClient } from "@/lib/supabase/server";

/**
 * The identity check before sensitive actions (roadmap 0.14, P17). The database is what enforces
 * it: giving and role-change rules need a check at most 15 minutes old
 * (supabase/migrations/20261226100500_devices_and_step_up.sql). The app only sends people to
 * /admin/verify first, so they see a prompt instead of empty pages.
 */
export const stepUpPages = ["/admin/finance", "/admin/settings"];

export type StepUpStatus = { verified: boolean; until: string | null; hasAuthenticator: boolean };

export const stepUpStatus = cache(async (): Promise<StepUpStatus> => {
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("step_up_status");
  if (error || !data) return { verified: false, until: null, hasAuthenticator: false };
  const status = data as { until: string | null; has_authenticator: boolean };
  return { verified: Boolean(status.until), until: status.until, hasAuthenticator: Boolean(status.has_authenticator) };
});

/** Where to go back to after the check: only dashboard pages, never another site. */
export function safeNext(value: unknown, fallback = "/admin") {
  const next = typeof value === "string" ? value : "";
  return /^\/admin(\/[\w\-/]*)?(\?[\w=&%\-.]*)?$/.test(next) && !next.startsWith("//") ? next : fallback;
}

export const verifyHref = (next: string) => `/admin/verify?next=${encodeURIComponent(next)}`;
