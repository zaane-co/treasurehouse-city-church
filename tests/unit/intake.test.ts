import { describe, expect, it } from "vitest";
import { formState, isPlausibleEmail, isPlausiblePhone, makeSlug, parseQuestions, phoneKey, statusForType } from "@/lib/intake";

describe("parseQuestions", () => {
  it("keeps well-formed questions and drops the rest", () => {
    const out = parseQuestions(
      JSON.stringify([
        { id: "dept", label: "Which department?", type: "choice", required: true, options: ["Choir", "Ushers", "Choir", " "] },
        { id: "x", label: "", type: "text" },
        { id: "y", label: "Bad type", type: "upload" },
        { id: "z", label: "One choice only", type: "choice", options: ["Only"] },
        { id: "baptised", label: "Baptised?", type: "yesno" },
      ])
    );
    expect(out).toEqual([
      { id: "dept", label: "Which department?", type: "choice", required: true, options: ["Choir", "Ushers"] },
      { id: "baptised", label: "Baptised?", type: "yesno", required: false, options: [] },
    ]);
  });

  it("gives repeated or unsafe ids a fresh one", () => {
    const out = parseQuestions([
      { id: "a", label: "One", type: "text" },
      { id: "a", label: "Two", type: "text" },
      { id: "bad id!", label: "Three", type: "text" },
    ]);
    expect(new Set(out.map((q) => q.id)).size).toBe(3);
    expect(out[0].id).toBe("a");
  });

  it("returns nothing for broken input", () => {
    expect(parseQuestions("not json")).toEqual([]);
    expect(parseQuestions({ label: "x" })).toEqual([]);
    expect(parseQuestions(null)).toEqual([]);
  });
});

describe("phoneKey", () => {
  it("matches local and international forms of the same number", () => {
    expect(phoneKey("0803 123 4567")).toBe(phoneKey("+234 803 123 4567"));
    expect(phoneKey("(0803)-123-4567")).toBe("8031234567");
  });
  it("leaves short numbers as their digits", () => {
    expect(phoneKey("12345")).toBe("12345");
    expect(phoneKey(null)).toBe("");
  });
});

describe("contact checks", () => {
  it("accepts real-looking phones and emails", () => {
    expect(isPlausiblePhone("0803 123 4567")).toBe(true);
    expect(isPlausiblePhone("+234 (803) 123-4567")).toBe(true);
    expect(isPlausiblePhone("call me")).toBe(false);
    expect(isPlausiblePhone("123")).toBe(false);
    expect(isPlausibleEmail("ada@example.com")).toBe(true);
    expect(isPlausibleEmail("ada@example")).toBe(false);
  });
});

describe("makeSlug", () => {
  it("makes a short, address-safe slug with a random ending", () => {
    const slug = makeSlug("Sunday First-Timers (Dec)!");
    expect(slug).toMatch(/^sunday-first-timers-dec-[a-z2-9]{5}$/);
    expect(makeSlug("Sunday First-Timers (Dec)!")).not.toBe(slug);
    expect(makeSlug("!!!")).toMatch(/^[a-z2-9]{5}$/);
  });
});

describe("formState", () => {
  const now = new Date("2026-12-26T12:00:00Z");
  it("is a draft until published, then open until it closes", () => {
    expect(formState({ is_published: false, closes_at: null }, now)).toBe("draft");
    expect(formState({ is_published: true, closes_at: null }, now)).toBe("open");
    expect(formState({ is_published: true, closes_at: "2026-12-27T00:00:00Z" }, now)).toBe("open");
    expect(formState({ is_published: true, closes_at: "2026-12-26T11:59:00Z" }, now)).toBe("closed");
  });
});

describe("statusForType", () => {
  it("adds members as active and everyone else as visitors", () => {
    expect(statusForType).toEqual({ member: "active", visitor: "visitor", new_convert: "visitor" });
  });
});
