import { describe, expect, it } from "vitest";
import { isoToLagosLocal, lagosLocalToIso } from "@/lib/lagos-time";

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

describe("isoToLagosLocal", () => {
  it("shows a UTC time as Lagos wall-clock time", () => {
    expect(isoToLagosLocal("2026-12-27T08:30:00.000Z")).toBe("2026-12-27T09:30");
  });
  it("crosses midnight", () => {
    expect(isoToLagosLocal("2026-12-31T23:15:00Z")).toBe("2027-01-01T00:15");
  });
  it("round-trips with lagosLocalToIso", () => {
    expect(isoToLagosLocal(lagosLocalToIso("2026-06-01T18:00"))).toBe("2026-06-01T18:00");
  });
  it("is empty for nothing or nonsense", () => {
    expect(isoToLagosLocal(null)).toBe("");
    expect(isoToLagosLocal("not a date")).toBe("");
  });
});
