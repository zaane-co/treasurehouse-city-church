import type { Metadata } from "next";
import { Coins, Info, ShieldCheck, UserPlus, UsersRound } from "lucide-react";
import { requireAccess } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { firstParam, formatDateTime } from "@/lib/format";
import { roleLabels, rolePrecedence, staffRoles, type Role } from "@/lib/permissions";
import { addStaff, revokeDevice, revokeSessions, setBranchAccess, setPreferredCurrency, updateRole } from "./actions";
import { currencies, currencyLabels } from "@/lib/currency";
import { preferredCurrency } from "@/lib/org";
import { Badge, Card, EmptyState, Field, Flash, PageHeader, SelectField, SubmitButton } from "@/components/admin/ui";

export const metadata: Metadata = { title: "Settings" };

function initials(name: string | null, email: string | null) {
  const source = (name || email || "?").trim();
  const parts = source.split(/[\s@.]+/).filter(Boolean);
  return ((parts[0]?.[0] ?? "") + (name && parts.length > 1 ? parts[parts.length - 1][0] : "")).toUpperCase() || "?";
}

export default async function SettingsPage({
  searchParams,
}: {
  searchParams: Promise<{ [key: string]: string | string[] | undefined }>;
}) {
  const profile = await requireAccess("/admin/settings");
  const params = await searchParams;
  const db = await createClient();

  // Staff of this church only. Every member who signs up has a profile with the member role too;
  // they're managed on the Members page, not here.
  const { data: people } = await db
    .from("profiles")
    .select("id, full_name, email, user_roles!inner(role, organization_id)")
    .eq("user_roles.organization_id", profile.organizationId)
    .in("user_roles.role", staffRoles)
    .order("created_at");

  const roleOptions = rolePrecedence.map((r) => ({ value: r, label: roleLabels[r] }));
  const staffIds = (people ?? []).map((p) => p.id);
  // Branches each person covers, and the devices they're signed in on (roadmap 1.12). The
  // database only shows a Super Admin the devices of their own church's staff.
  const [{ data: branches }, { data: access }, { data: devices }] = await Promise.all([
    db.from("branches").select("id, name").eq("organization_id", profile.organizationId).order("name"),
    staffIds.length
      ? db.from("branch_access").select("profile_id, branch_id").in("profile_id", staffIds)
      : Promise.resolve({ data: [] as { profile_id: string; branch_id: string }[] }),
    staffIds.length
      ? db
          .from("devices")
          .select("id, profile_id, label, last_seen_at")
          .in("profile_id", staffIds)
          .is("revoked_at", null)
          .order("last_seen_at", { ascending: false })
      : Promise.resolve({ data: [] as { id: string; profile_id: string | null; label: string | null; last_seen_at: string }[] }),
  ]);
  const branchesOf = (id: string) => new Set((access ?? []).filter((a) => a.profile_id === id).map((a) => a.branch_id));
  const devicesOf = (id: string) => (devices ?? []).filter((d) => d.profile_id === id);
  const preferred = await preferredCurrency(profile.organizationId);
  const team = (people ?? []).map((p) => ({
    ...p,
    role: (p.user_roles as { role: Role; organization_id: string }[]).find((r) => r.organization_id === profile.organizationId)?.role,
  }));

  return (
    <>
      <PageHeader title="Settings" description="Who can sign in, what they can see, and church-wide defaults." />
      <Flash error={firstParam(params.error)} notice={firstParam(params.notice)} />

      <div className="grid gap-6 xl:grid-cols-3">
        <Card
          title="Team and roles"
          description="A role decides which pages someone can see and what they can change."
          className="xl:col-span-2 xl:self-start"
          flush
        >
          {team.length === 0 ? (
            <EmptyState icon={UsersRound} text="No accounts yet." />
          ) : (
            <ul className="divide-y divide-border">
              {team.map((p) => {
                const isMe = p.id === profile.id;
                return (
                  <li key={p.id} className="flex flex-col gap-3 px-5 py-3.5 sm:flex-row sm:flex-wrap sm:items-center">
                    <div className="flex min-w-0 flex-1 items-center gap-3">
                      <span
                        className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-sm font-bold ${
                          isMe ? "bg-navy text-accent" : "bg-accent/60 text-accent-foreground"
                        }`}
                      >
                        {initials(p.full_name, p.email)}
                      </span>
                      <div className="min-w-0">
                        <p className="flex flex-wrap items-center gap-2">
                          <span className={`truncate font-semibold ${p.full_name ? "text-foreground" : "italic text-muted"}`}>
                            {p.full_name || "No name yet"}
                          </span>
                          {isMe && <Badge tone="accent">You</Badge>}
                        </p>
                        <p className="truncate text-sm text-muted">{p.email}</p>
                      </div>
                    </div>

                    {isMe ? (
                      <span className="inline-flex items-center gap-1.5 text-sm font-medium text-foreground sm:pr-1">
                        <ShieldCheck className="h-4 w-4 text-accent-ink" aria-hidden />
                        {p.role ? roleLabels[p.role] : "No role"}
                      </span>
                    ) : (
                      <form action={updateRole} className="flex items-center gap-2 pl-[52px] sm:pl-0">
                        <input type="hidden" name="id" value={p.id} />
                        <label className="sr-only" htmlFor={`role-${p.id}`}>
                          Role for {p.full_name || p.email}
                        </label>
                        <select
                          id={`role-${p.id}`}
                          name="role"
                          defaultValue={p.role ?? "member"}
                          className="h-9 w-48 rounded-lg border border-border bg-card px-2.5 text-sm text-foreground focus:border-accent-dark focus:outline-none focus:ring-2 focus:ring-accent/60"
                        >
                          {roleOptions.map((o) => (
                            <option key={o.value} value={o.value}>
                              {o.label}
                            </option>
                          ))}
                        </select>
                        <SubmitButton size="sm" variant="secondary">
                          Save
                        </SubmitButton>
                        <SubmitButton size="sm" variant="ghost" formAction={revokeSessions}>
                          Sign out everywhere
                        </SubmitButton>
                      </form>
                    )}
                    {!isMe && (
                      <details className="pl-[52px] text-sm sm:basis-full">
                        <summary className="cursor-pointer text-muted hover:text-foreground">
                          Branches and devices
                        </summary>
                        <div className="mt-3 grid gap-4 sm:grid-cols-2">
                          <form action={setBranchAccess} className="space-y-2">
                            <input type="hidden" name="id" value={p.id} />
                            <p className="font-medium text-foreground">Branches they cover</p>
                            {(branches ?? []).length === 0 ? (
                              <p className="text-muted">This church has no branches yet.</p>
                            ) : (
                              (branches ?? []).map((b) => (
                                <label key={b.id} className="flex items-center gap-2">
                                  <input
                                    type="checkbox"
                                    name="branch"
                                    value={b.id}
                                    defaultChecked={branchesOf(p.id).has(b.id)}
                                    className="h-4 w-4 rounded border-border"
                                  />
                                  {b.name}
                                </label>
                              ))
                            )}
                            <p className="text-xs text-muted">None ticked: the whole church.</p>
                            <SubmitButton size="sm" variant="secondary">
                              Save branches
                            </SubmitButton>
                          </form>
                          <div className="space-y-2">
                            <p className="font-medium text-foreground">Signed in on</p>
                            {devicesOf(p.id).length === 0 ? (
                              <p className="text-muted">No devices recorded.</p>
                            ) : (
                              <ul className="space-y-2">
                                {devicesOf(p.id).map((d) => (
                                  <li key={d.id}>
                                    <form action={revokeDevice} className="flex items-center justify-between gap-2">
                                      <input type="hidden" name="device" value={d.id} />
                                      <span>
                                        <span className="block text-foreground">{d.label || "Unknown device"}</span>
                                        <span className="block text-xs text-muted">Last used {formatDateTime(d.last_seen_at)}</span>
                                      </span>
                                      <SubmitButton size="sm" variant="ghost">
                                        Sign out
                                      </SubmitButton>
                                    </form>
                                  </li>
                                ))}
                              </ul>
                            )}
                          </div>
                        </div>
                      </details>
                    )}
                  </li>
                );
              })}
            </ul>
          )}
        </Card>

        <div className="space-y-6">
          <Card title="Add staff" description="Give an email address a role.">
            <form action={addStaff} className="space-y-4">
              <Field label="Full name" name="full_name" />
              <Field label="Email" name="email" type="email" required />
              <SelectField label="Role" name="role" required defaultValue="administrator" options={roleOptions} />
              <SubmitButton>
                <UserPlus className="h-4 w-4" aria-hidden />
                Add staff
              </SubmitButton>
            </form>
            <div className="mt-4 flex gap-2.5 rounded-lg bg-surface p-3 text-xs leading-relaxed text-muted">
              <Info className="mt-0.5 h-3.5 w-3.5 shrink-0 text-accent-ink" aria-hidden />
              <p>
                They can then use Continue with Google with that email. For email and password, create the same
                email under Authentication in Supabase, then they choose their own password with Forgot password.
              </p>
            </div>
          </Card>

          <Card title="Preferred currency" description="The default on the giving form and the first total shown.">
            <form action={setPreferredCurrency} className="flex items-end gap-3">
              <div className="flex-1">
                <SelectField
                  label="Currency"
                  name="currency"
                  required
                  defaultValue={preferred}
                  options={currencies.map((c) => ({ value: c, label: currencyLabels[c] }))}
                />
              </div>
              <SubmitButton variant="secondary">
                <Coins className="h-4 w-4" aria-hidden />
                Save
              </SubmitButton>
            </form>
            <p className="mt-3 text-xs leading-relaxed text-muted">
              Gifts can still be recorded in either currency, and each keeps its own. Naira and dollars are totalled
              separately, never converted.
            </p>
          </Card>
        </div>
      </div>
    </>
  );
}
