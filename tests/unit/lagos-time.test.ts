import { describe, expect, it } from "vitest";
import { lagosLocalToIso } from "@/lib/lagos-time";

describe("lagosLocalToIso", () => {
  it("reads the time as Lagos time, one hour ahead of UTC", () => {
    expect(lagosLocalToIso("2026-12-27T09:30")).toBe("2026-12-27T08:30:00.000Z");
  });

  it("accepts seconds", () => {
    expect(lagosLocalToIso("2026-12-27T09:30:15")).toBe("2026-12-27T08:30:15.000Z");
  });

  it("moves to the previous UTC day just after midnight", () => {
    expect(lagosLocalToIso("2027-01-01T00:30")).toBe("2026-12-31T23:30:00.000Z");
  });

  it("gives null for an empty value", () => {
    expect(lagosLocalToIso("")).toBeNull();
    expect(lagosLocalToIso(null)).toBeNull();
    expect(lagosLocalToIso(undefined)).toBeNull();
  });

  it("gives undefined for something that is not a time", () => {
    expect(lagosLocalToIso("next sunday")).toBeUndefined();
    expect(lagosLocalToIso("2026-12-27")).toBeUndefined();
    expect(lagosLocalToIso("2026-13-45T25:99")).toBeUndefined();
  });
});
