/**
 * Where a login stands with its church member record, from public.claim_member_record()
 * (supabase/migrations/20261226102000_remove_link_requests.sql).
 * - linked: the login is tied to a member record
 * - pending: not linked yet, because no church is marked for sign-ups; the next visit tries again
 * - unconfirmed: the email isn't confirmed yet, so nothing links
 * - signed_out: no session
 * - unavailable: the check itself failed; the app keeps working and tries again next load
 */
export type LinkStatus =
  | { status: "linked"; memberId: string }
  | { status: "pending" }
  | { status: "unconfirmed" }
  | { status: "signed_out" }
  | { status: "unavailable" };

/** Reads the RPC's reply defensively: anything unexpected counts as unavailable, never as linked. */
export function parseClaim(data: unknown, error: unknown): LinkStatus {
  if (error || !data || typeof data !== "object") return { status: "unavailable" };
  const d = data as Record<string, unknown>;
  switch (d.status) {
    case "linked":
      return typeof d.member_id === "string" && d.member_id ? { status: "linked", memberId: d.member_id } : { status: "unavailable" };
    case "pending":
      return { status: "pending" };
    case "unconfirmed":
      return { status: "unconfirmed" };
    case "signed_out":
      return { status: "signed_out" };
    default:
      return { status: "unavailable" };
  }
}
