import { beforeEach, describe, expect, it, vi } from "vitest";
import { searchFilter, searchWords } from "@/lib/devotional-search";
import { lagosToday } from "@/lib/devotionals";
import { fakeDb } from "./fake-db";

const state = vi.hoisted(() => ({ db: null as unknown, user: "u1" as string | null }));
vi.mock("@/lib/supabase/server", () => ({ createClient: async () => state.db }));
const { pastDevotionals } = await import("@/app/app/devotionals");
const { GET } = await import("@/app/api/devotionals/recent/route");

let ops: ReturnType<typeof fakeDb>["ops"];
const use = (answer?: Parameters<typeof fakeDb>[0]) => {
  const fake = fakeDb(answer);
  state.db = { ...fake.db, auth: { getClaims: async () => ({ data: state.user ? { claims: { sub: state.user } } : null }) } };
  ops = fake.ops;
};
beforeEach(() => {
  state.user = "u1";
  use(() => ({ data: [] }));
});
const released = [["eq", "status", "approved"], ["lte", "devotional_date", lagosToday()]];

describe("what is looked for", () => {
  it("is each word typed", () => {
    expect(searchWords("  Waiting   on GOD ")).toEqual(["waiting", "on", "god"]);
    expect(searchWords("a b c d")).toEqual([]);
    expect(searchWords("one two three four five six seven")).toHaveLength(6);
  });

  it("keeps a Bible reference in one piece", () => {
    expect(searchWords("John 3:16")).toEqual(["john 3:16"]);
    expect(searchWords("1 Peter 2 grace")).toEqual(["1 peter 2", "grace"]);
    expect(searchWords("love 2 Corinthians 13")).toEqual(["love", "2 corinthians 13"]);
    expect(searchWords("Psalm 27, hope")).toEqual(["psalm 27", "hope"]);
  });

  it("drops anything that means something to the database", () => {
    expect(searchWords(`%),status.eq.draft`)).toEqual(["status", "eq", "draft"]);
    expect(searchWords(`"god\\" * _`)).toEqual(["god"]);
    expect(searchFilter("god's")).toContain(`exhortation.ilike."%god_s%"`);
    expect(searchWords("God’s")).toEqual(["god's"]);
  });
});

describe("searching the archive", () => {
  it("needs every word, and never looks past today or at unapproved ones", async () => {
    await pastDevotionals({ search: "grace John 3" });
    expect(ops[0].filters).toEqual(expect.arrayContaining(released));
    expect(ops[0].filters.filter(([f]) => f === "or")).toEqual([["or", searchFilter("grace")], ["or", searchFilter("john 3")]]);
  });

  it("finds nothing for a search with no words in it", async () => {
    expect(await pastDevotionals({ search: "?!" })).toEqual([]);
    expect(ops).toHaveLength(0);
  });
});

describe("the download for reading offline", () => {
  it("is the last 14 released days, never kept by anything in between", async () => {
    use(() => ({ data: [{ id: "d1", devotional_date: "2026-12-26", topic: "Grace", exhortation: "Text" }] }));
    const response = await GET();
    expect(response.headers.get("cache-control")).toBe("private, no-store");
    expect(await response.json()).toMatchObject({ days: [{ id: "d1", date: "2026-12-26", title: "Grace", body: "Text" }] });
    expect(ops[0].filters).toEqual(expect.arrayContaining([...released, ["limit", 14]]));
  });

  it("is refused when signed out, and an error when the database fails", async () => {
    use(() => ({ error: { message: "down" } }));
    expect((await GET()).status).toBe(503);
    state.user = null;
    expect((await GET()).status).toBe(401);
  });
});
