import { describe, expect, it } from "vitest";
import { parseClaim } from "@/lib/member-link";

describe("parseClaim", () => {
  it("reads a linked reply", () => {
    expect(parseClaim({ status: "linked", member_id: "m1" }, null)).toEqual({ status: "linked", memberId: "m1" });
  });

  it("reads a pending reply", () => {
    expect(parseClaim({ status: "pending", request_id: "r1" }, null)).toEqual({ status: "pending", requestId: "r1" });
  });

  it("reads unconfirmed and signed out", () => {
    expect(parseClaim({ status: "unconfirmed" }, null)).toEqual({ status: "unconfirmed" });
    expect(parseClaim({ status: "signed_out" }, null)).toEqual({ status: "signed_out" });
  });

  it("never treats an error or a malformed reply as linked", () => {
    expect(parseClaim({ status: "linked", member_id: "m1" }, { message: "boom" })).toEqual({ status: "unavailable" });
    expect(parseClaim({ status: "linked" }, null)).toEqual({ status: "unavailable" });
    expect(parseClaim({ status: "pending" }, null)).toEqual({ status: "unavailable" });
    expect(parseClaim({ status: "admin" }, null)).toEqual({ status: "unavailable" });
    expect(parseClaim(null, null)).toEqual({ status: "unavailable" });
    expect(parseClaim("linked", null)).toEqual({ status: "unavailable" });
  });
});
