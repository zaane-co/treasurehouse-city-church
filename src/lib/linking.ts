/** Shared by the staff Link requests page and the member app (roadmap task 0.12). */

export type ClaimResult =
  | { status: "linked"; member_id: string; created?: boolean }
  | { status: "pending"; request_id: string }
  | { status: "unconfirmed" }
  | { status: "signed_out" };

/** Turns the database's refusal into words for the page. */
export function linkError(message: string | undefined) {
  if (!message) return "Could not link this account.";
  if (/already belongs/i.test(message)) return "That member record already belongs to another login.";
  if (/not waiting/i.test(message)) return "Someone has already dealt with this request.";
  if (/cannot decline|cannot review/i.test(message)) return "You cannot change this request.";
  if (/cannot link|another church/i.test(message)) return "You can only link to members in the branches you cover.";
  return "Could not link this account.";
}
