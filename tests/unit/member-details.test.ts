import { describe, expect, it } from "vitest";
import { toRpcArgs, validateMemberDetails, type MemberDetails } from "@/lib/member-details";

const today = "2026-12-26";
const ok: MemberDetails = {
  firstName: "Ada",
  lastName: "Obi",
  preferredName: "",
  phone: "0803 123 4567",
  dateOfBirth: "1990-05-01",
  addressLine1: "",
  city: "Lekki",
  region: "Lagos",
  country: "Nigeria",
  emailOptIn: true,
};

describe("validateMemberDetails", () => {
  it("accepts a normal set of details", () => {
    expect(validateMemberDetails(ok, today)).toEqual({});
  });

  it("needs first and last name", () => {
    const e = validateMemberDetails({ ...ok, firstName: " ", lastName: "" }, today);
    expect(e.firstName).toBeTruthy();
    expect(e.lastName).toBeTruthy();
  });

  it("allows an empty phone but checks a typed one", () => {
    expect(validateMemberDetails({ ...ok, phone: "" }, today).phone).toBeUndefined();
    expect(validateMemberDetails({ ...ok, phone: "call me" }, today).phone).toBeTruthy();
  });

  it("refuses a birthday in the future or before 1900", () => {
    expect(validateMemberDetails({ ...ok, dateOfBirth: "2027-01-01" }, today).dateOfBirth).toBeTruthy();
    expect(validateMemberDetails({ ...ok, dateOfBirth: "1850-01-01" }, today).dateOfBirth).toBeTruthy();
    expect(validateMemberDetails({ ...ok, dateOfBirth: "" }, today).dateOfBirth).toBeUndefined();
  });

  it("limits long values", () => {
    expect(validateMemberDetails({ ...ok, firstName: "x".repeat(81) }, today).firstName).toBeTruthy();
    expect(validateMemberDetails({ ...ok, city: "x".repeat(201) }, today).city).toBeTruthy();
  });
});

describe("toRpcArgs", () => {
  it("trims, and sends empty optional fields as null", () => {
    const args = toRpcArgs({ ...ok, firstName: " Ada ", preferredName: "  ", addressLine1: "", dateOfBirth: "" });
    expect(args.p_first_name).toBe("Ada");
    expect(args.p_preferred_name).toBeNull();
    expect(args.p_address_line_1).toBeNull();
    expect(args.p_date_of_birth).toBeNull();
    expect(args.p_email_opt_in).toBe(true);
  });

  it("never sends email or status", () => {
    const keys = Object.keys(toRpcArgs(ok));
    expect(keys.some((k) => /email$|status|branch|organization/.test(k))).toBe(false);
  });
});
