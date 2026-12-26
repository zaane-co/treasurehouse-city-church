import type { Metadata } from "next";
import { LogOut, ShieldCheck } from "lucide-react";
import { requireAccess } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { stepUpStatus } from "@/lib/step-up";
import { firstParam, formatDateTime } from "@/lib/format";
import { Badge, Card, Flash, PageHeader, SubmitButton } from "@/components/admin/ui";
import { removeAuthenticator, signOutDevice } from "./actions";
import { AuthenticatorSetup } from "./AuthenticatorSetup";

export const metadata: Metadata = { title: "Sign-in and security" };

type Device = { id: string; session_id: string; label: string | null; last_seen_at: string; created_at: string; revoked_at: string | null };

/** Every staff member's own security: the authenticator app (0.14) and where they're signed in (0.13). */
export default async function SecurityPage({
  searchParams,
}: {
  searchParams: Promise<{ [key: string]: string | string[] | undefined }>;
}) {
  await requireAccess("/admin");
  const params = await searchParams;
  const supabase = await createClient();
  const [{ data: factors }, { data: claims }, status] = await Promise.all([
    supabase.auth.mfa.listFactors(),
    supabase.auth.getClaims(),
    stepUpStatus(),
  ]);
  const sessionId = (claims?.claims as { session_id?: string; sub?: string } | undefined)?.session_id;
  const userId = (claims?.claims as { sub?: string } | undefined)?.sub ?? "";
  const { data: devices } = await supabase
    .from("devices")
    .select("id, session_id, label, last_seen_at, created_at, revoked_at")
    .eq("user_id", userId)
    .is("revoked_at", null)
    .order("last_seen_at", { ascending: false })
    .limit(20);
  const apps = factors?.totp ?? [];

  return (
    <>
      <PageHeader title="Sign-in and security" description="Your authenticator app, and the devices you're signed in on." />
      <Flash error={firstParam(params.error)} notice={firstParam(params.notice)} />

      <div className="grid max-w-5xl gap-6 lg:grid-cols-2">
        <Card
          title="Authenticator app"
          description="Used to confirm it's you before giving records and role changes. Without one, we email you a code."
        >
          {apps.length > 0 ? (
            <ul className="space-y-3">
              {apps.map((f) => (
                <li key={f.id} className="flex flex-wrap items-center justify-between gap-3">
                  <span className="flex items-center gap-2 text-sm text-foreground">
                    <ShieldCheck className="h-4 w-4 text-success" aria-hidden />
                    {f.friendly_name || "Authenticator app"}
                    <span className="text-muted">· added {formatDateTime(f.created_at)}</span>
                  </span>
                  <form action={removeAuthenticator}>
                    <input type="hidden" name="factor_id" value={f.id} />
                    <SubmitButton variant="ghost" size="sm">
                      Remove
                    </SubmitButton>
                  </form>
                </li>
              ))}
            </ul>
          ) : (
            <AuthenticatorSetup />
          )}
          {status.until && (
            <p className="mt-4 text-xs text-muted">Confirmed on this device until {formatDateTime(status.until)}.</p>
          )}
        </Card>

        <Card title="Where you're signed in" description="Sign out of a device you no longer use or have lost." flush>
          <ul className="divide-y divide-border">
            {((devices ?? []) as Device[]).map((d) => (
              <li key={d.id} className="flex flex-wrap items-center justify-between gap-3 px-5 py-3">
                <span className="min-w-0">
                  <span className="flex items-center gap-2 font-medium text-foreground">
                    {d.label ?? "Unknown device"}
                    {d.session_id === sessionId && <Badge tone="success">This device</Badge>}
                  </span>
                  <span className="block text-sm text-muted">Last used {formatDateTime(d.last_seen_at)}</span>
                </span>
                {d.session_id !== sessionId && (
                  <form action={signOutDevice}>
                    <input type="hidden" name="device_id" value={d.id} />
                    <SubmitButton variant="ghost" size="sm">
                      <LogOut className="h-4 w-4" aria-hidden />
                      Sign out
                    </SubmitButton>
                  </form>
                )}
              </li>
            ))}
            {(devices ?? []).length === 0 && <li className="px-5 py-4 text-sm text-muted">Only this device so far.</li>}
          </ul>
        </Card>
      </div>
    </>
  );
}
