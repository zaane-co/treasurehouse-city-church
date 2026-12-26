import { isPlausiblePhone } from "@/lib/intake";

/**
 * What a member may change about themselves from the app, sent to
 * public.update_my_member_details(). Email, status, branch and church dates stay staff-only.
 */
export type MemberDetails = {
  firstName: string;
  lastName: string;
  preferredName: string;
  phone: string;
  dateOfBirth: string;
  addressLine1: string;
  city: string;
  region: string;
  country: string;
  emailOptIn: boolean;
};

export type MemberDetailsErrors = Partial<Record<keyof MemberDetails, string>>;

const limits: Partial<Record<keyof MemberDetails, number>> = {
  firstName: 80,
  lastName: 80,
  preferredName: 200,
  phone: 30,
  addressLine1: 200,
  city: 200,
  region: 200,
  country: 200,
};

/** `today` is the date in Lagos as YYYY-MM-DD, passed in so tests don't depend on the clock. */
export function validateMemberDetails(d: MemberDetails, today: string): MemberDetailsErrors {
  const errors: MemberDetailsErrors = {};
  if (!d.firstName.trim()) errors.firstName = "Enter your first name.";
  if (!d.lastName.trim()) errors.lastName = "Enter your last name.";

  for (const [key, max] of Object.entries(limits) as [keyof MemberDetails, number][]) {
    const value = d[key];
    if (typeof value === "string" && value.trim().length > max && !errors[key]) errors[key] = `Keep this under ${max} characters.`;
  }

  if (d.phone.trim() && !errors.phone && !isPlausiblePhone(d.phone)) errors.phone = "Check the phone number.";

  if (d.dateOfBirth) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(d.dateOfBirth) || Number.isNaN(new Date(`${d.dateOfBirth}T00:00:00Z`).getTime())) {
      errors.dateOfBirth = "Enter a valid date.";
    } else if (d.dateOfBirth > today) {
      errors.dateOfBirth = "Your date of birth can't be in the future.";
    } else if (d.dateOfBirth < "1900-01-01") {
      errors.dateOfBirth = "Check the year.";
    }
  }
  return errors;
}

/** Reads the My details form's fields (names match the inputs in DetailsForm). */
export function detailsFromForm(form: FormData): MemberDetails {
  const text = (name: string) => String(form.get(name) ?? "").slice(0, 400);
  return {
    firstName: text("first_name"),
    lastName: text("last_name"),
    preferredName: text("preferred_name"),
    phone: text("phone"),
    dateOfBirth: text("date_of_birth"),
    addressLine1: text("address_line_1"),
    city: text("city"),
    region: text("region"),
    country: text("country"),
    emailOptIn: form.get("email_opt_in") === "on",
  };
}

/** Today in Lagos as YYYY-MM-DD, for the date-of-birth check. */
export function lagosToday(now = new Date()) {
  return now.toLocaleDateString("en-CA", { timeZone: "Africa/Lagos" });
}

/** The RPC's arguments: trimmed, with empty optional fields sent as null. */
export function toRpcArgs(d: MemberDetails) {
  const opt = (v: string) => v.trim() || null;
  return {
    p_first_name: d.firstName.trim(),
    p_last_name: d.lastName.trim(),
    p_preferred_name: opt(d.preferredName),
    p_phone: opt(d.phone),
    p_date_of_birth: d.dateOfBirth || null,
    p_address_line_1: opt(d.addressLine1),
    p_city: opt(d.city),
    p_region: opt(d.region),
    p_country: opt(d.country),
    p_email_opt_in: d.emailOptIn,
  };
}
