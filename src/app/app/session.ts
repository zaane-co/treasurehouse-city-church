import { cache } from "react";
import { isAuthRetryableFetchError } from "@supabase/supabase-js";
import { redirect } from "next/navigation";
import { profileFor, supabaseConfigured } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { parseClaim, type LinkStatus } from "@/lib/member-link";
import { recordDevice } from "@/lib/devices";

/** The sign-in server couldn't be reached: not the same as signed out (0.23). */
export class ConnectionError extends Error {
  constructor() {
    super("Couldn't reach the church's server.");
    this.name = "ConnectionError";
  }
}

export type MemberSession = {
  /** The login's id: names this account's offline queue on the phone. */
  userId: string;
  email: string;
  name: string;
  firstName: string;
  initials: string;
  /** Has a staff role, so can also open the staff dashboard. */
  isStaff: boolean;
  /** Where this login stands with its church member record. */
  link: LinkStatus;
  /** Active groups this member leads (as the group's leader, or with the leader role). Shows the Leader tab. */
  ledGroups: { id: string; name: string }[];
};

/**
 * The signed-in member, read once per request and shared by the layout and pages.
 * Each load calls claim_member_record(), which ties the login to its member record (matching by
 * email, or creating one for someone new). Church data opens up once linked.
 * Signed-out visitors are sent to the member sign-in (the proxy normally does this first).
 */
export const getMemberSession = cache(async (): Promise<MemberSession> => {
  if (!supabaseConfigured) redirect("/login");

  const supabase = await createClient();
  const {
    data: { user },
    error,
  } = await supabase.auth.getUser();
  // Couldn't reach the sign-in server is not the same as signed out: never send someone to the
  // sign-in page over a bad connection (0.23). The error screen offers to try again instead.
  if (!user && error && isAuthRetryableFetchError(error)) throw new ConnectionError();
  if (!user) redirect("/login");
  // Lists this phone under the member's devices so a lost one can be signed out (P18).
  await recordDevice(supabase);

  // Claim first: it may create the profile and add the member role that profileFor then reads.
  const claim = await supabase.rpc("claim_member_record");
  const link = parseClaim(claim.data, claim.error);
  if (link.status === "signed_out") redirect("/login");

  const memberId = link.status === "linked" ? link.memberId : null;
  const [profile, record, leading, leaderRoles] = await Promise.all([
    profileFor(supabase),
    link.status === "linked"
      ? supabase.from("members").select("first_name, preferred_name, last_name").eq("id", link.memberId).maybeSingle()
      : Promise.resolve({ data: null }),
    memberId
      ? supabase.from("groups").select("id, name").eq("leader_member_id", memberId).eq("is_active", true)
      : Promise.resolve({ data: [] }),
    memberId
      ? supabase
          .from("group_memberships")
          .select("groups(id, name, is_active)")
          .eq("member_id", memberId)
          .eq("membership_role", "leader")
          .is("ended_at", null)
      : Promise.resolve({ data: [] }),
  ]);

  type G = { id: string; name: string; is_active?: boolean };
  const led = new Map<string, string>();
  for (const g of (leading.data ?? []) as G[]) led.set(g.id, g.name);
  for (const row of (leaderRoles.data ?? []) as { groups: G | G[] | null }[]) {
    for (const g of Array.isArray(row.groups) ? row.groups : row.groups ? [row.groups] : []) {
      if (g.is_active !== false) led.set(g.id, g.name);
    }
  }

  const meta = user.user_metadata as { full_name?: string; name?: string } | undefined;
  const email = user.email ?? profile?.email ?? "";
  const m = record.data as { first_name: string; preferred_name: string | null; last_name: string } | null;
  const name =
    (m ? `${m.first_name} ${m.last_name}` : "") ||
    (profile?.fullName && profile.fullName !== email ? profile.fullName : "") ||
    meta?.full_name ||
    meta?.name ||
    "";
  const parts = name.trim().split(/\s+/).filter(Boolean);

  return {
    userId: user.id,
    email,
    name: name || email,
    firstName: m?.preferred_name || parts[0] || "",
    initials: (parts.length > 0 ? `${parts[0][0]}${parts.length > 1 ? parts[parts.length - 1][0] : ""}` : email[0] ?? "?").toUpperCase(),
    isStaff: Boolean(profile && profile.role !== "member"),
    link,
    ledGroups: [...led].map(([id, name]) => ({ id, name })).sort((a, b) => a.name.localeCompare(b.name)),
  };
});
