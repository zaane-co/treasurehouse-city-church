"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import {
  lagosToday,
  toRpcArgs,
  validateMemberDetails,
  type MemberDetails,
  type MemberDetailsErrors,
} from "@/lib/member-details";

export type DetailsFormState = {
  ok: boolean;
  message?: string;
  errors?: MemberDetailsErrors;
  /** What was typed, so the form keeps it after a failed save. */
  values?: MemberDetails;
  /** The server couldn't be reached or failed: worth trying again, unlike a refused value. */
  retryable?: boolean;
};

/**
 * Saves the member's own details. Also called by the offline queue with details saved on the
 * phone while offline; the latest version wins, so sending one twice is harmless.
 */
export async function submitMyDetails(details: MemberDetails): Promise<DetailsFormState> {
  const input: Partial<MemberDetails> = details && typeof details === "object" ? details : {};
  const values: MemberDetails = {
    firstName: String(input.firstName ?? "").slice(0, 400),
    lastName: String(input.lastName ?? "").slice(0, 400),
    preferredName: String(input.preferredName ?? "").slice(0, 400),
    phone: String(input.phone ?? "").slice(0, 400),
    dateOfBirth: String(input.dateOfBirth ?? "").slice(0, 400),
    addressLine1: String(input.addressLine1 ?? "").slice(0, 400),
    city: String(input.city ?? "").slice(0, 400),
    region: String(input.region ?? "").slice(0, 400),
    country: String(input.country ?? "").slice(0, 400),
    emailOptIn: input.emailOptIn === true,
  };

  const errors = validateMemberDetails(values, lagosToday());
  if (Object.keys(errors).length > 0) return { ok: false, errors, values, message: "Check the highlighted fields." };

  const supabase = await createClient();
  const { data, error } = await supabase.rpc("update_my_member_details", toRpcArgs(values));
  if (error) {
    // 22023: the database refused a value; its message is written for people ("phone is too long").
    const message =
      error.code === "22023" && error.message
        ? `${error.message.charAt(0).toUpperCase()}${error.message.slice(1)}.`
        : "We couldn't save that. Check your connection and try again.";
    return { ok: false, values, message, retryable: error.code !== "22023" };
  }
  if (data !== true) return { ok: false, values, message: "Your account isn't linked to a church record yet." };

  revalidatePath("/app", "layout");
  return { ok: true, values, message: "Saved. The church office now has your new details." };
}
