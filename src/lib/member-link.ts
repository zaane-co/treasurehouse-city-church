/**
 * Where a login stands with its church member record, from public.claim_member_record()
 * (supabase/migrations/20261226100200_account_linking.sql).
 * - linked: the login is tied to a member record
 * - pending: not linked yet (no longer expected: sign-ups are linked or given a new record)
 * - unconfirmed: the email isn't confirmed yet, so nothing links
 * - signed_out: no session
 * - unavailable: the check itself failed; the app keeps working and tries again next load
 */
export type LinkStatus =
  | { status: "linked"; memberId: string }
  | { status: "pending"; requestId: string }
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
      return typeof d.request_id === "string" && d.request_id
        ? { status: "pending", requestId: d.request_id }
        : { status: "unavailable" };
    case "unconfirmed":
      return { status: "unconfirmed" };
    case "signed_out":
      return { status: "signed_out" };
    default:
      return { status: "unavailable" };
  }
}
