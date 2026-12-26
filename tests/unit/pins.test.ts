import { describe, expect, it } from "vitest";
import { isPinAudience, isPinned, MAX_PIN_DAYS, pinAudienceOf, pinDay, pinRolesFor, pinUntil } from "@/lib/pins";

describe("pin audiences", () => {
  it("turns each choice into roles and back", () => {
    expect(pinRolesFor("everyone")).toBeNull();
    expect(pinRolesFor("members")).toEqual(["member"]);
    expect(pinRolesFor("staff")).toEqual(["super_admin", "pastor", "administrator"]);
    for (const a of ["everyone", "members", "staff"] as const) expect(pinAudienceOf(pinRolesFor(a))).toBe(a);
  });

  it("reads other role sets as everyone, and checks the choice", () => {
    expect(pinAudienceOf(["administrator", "super_admin", "pastor"])).toBe("staff");
    expect(pinAudienceOf(["finance_officer"])).toBe("everyone");
    expect(isPinAudience("staff")).toBe(true);
    expect(isPinAudience("toString")).toBe(false);
  });
});

describe("pinUntil", () => {
  const today = "2026-12-26";

  it("pins to the end of the chosen Lagos day", () => {
    expect(pinUntil("2026-12-31", today)).toEqual({ iso: "2026-12-31T22:59:59.000Z" });
    expect(pinUntil(today, today)).toEqual({ iso: "2026-12-26T22:59:59.000Z" });
  });

  it("refuses past days, days too far ahead and nonsense", () => {
    expect(pinUntil("2026-12-25", today)).toHaveProperty("error");
    expect(pinUntil("2027-12-31", today)).toEqual({ error: `Pin for ${MAX_PIN_DAYS} days at most.` });
    expect(pinUntil("", today)).toHaveProperty("error");
    expect(pinUntil("2026-02-31x", today)).toHaveProperty("error");
  });
});

it("knows whether a pin is still on, and which day it ends", () => {
  const now = new Date("2026-12-26T12:00:00Z");
  expect(isPinned("2026-12-26T22:59:59Z", now)).toBe(true);
  expect(isPinned("2026-12-26T11:00:00Z", now)).toBe(false);
  expect(isPinned(null, now)).toBe(false);
  expect(pinDay("2026-12-31T22:59:59Z")).toBe("2026-12-31");
});
