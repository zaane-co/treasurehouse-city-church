import { beforeEach, describe, expect, it, vi } from "vitest";
import { dayFromPath, forgetDevotionals, keepDevotionals, needsRefresh, type SavedDevotionals, type SavedStore } from "@/lib/saved-devotionals";

const NOW = Date.parse("2026-12-26T07:00:00Z");
const MIN = 60_000;
const day = (date: string) => ({ id: date, date, title: `For ${date}`, body: "" });
const prefs = { theme: "system", textSize: "md" } as const;
const saved = (over: Partial<SavedDevotionals> = {}): SavedDevotionals => ({ userId: "u1", savedAt: NOW, days: [day("2026-12-26")], ...prefs, ...over });

let kept: SavedDevotionals | null;
const store: SavedStore = { read: async () => kept, write: async (s) => void (kept = s), clear: async () => void (kept = null) };
const answer = (status: number, days?: unknown) => vi.fn(async () => new Response(days === undefined ? null : JSON.stringify({ days }), { status }));
const keep = (get: ReturnType<typeof answer>, over = {}) =>
  keepDevotionals(store, { userId: "u1", prefs, today: "2026-12-26", now: NOW, fetch: get as unknown as typeof fetch, ...over });

beforeEach(() => {
  kept = null;
});

describe("when the phone's copy is out of date", () => {
  const check = (s: SavedDevotionals | null, today = "2026-12-26") => needsRefresh(s, "u1", today, NOW);

  it("has none, or someone else's", () => {
    expect(check(null)).toBe(true);
    expect(check(saved({ userId: "u2" }))).toBe(true);
  });

  it("waits 3 hours when today's is there, 10 minutes when it isn't", () => {
    expect(check(saved({ savedAt: NOW - 170 * MIN }))).toBe(false);
    expect(check(saved({ savedAt: NOW - 181 * MIN }))).toBe(true);
    expect(check(saved({ savedAt: NOW - 9 * MIN }), "2026-12-27")).toBe(false);
    expect(check(saved({ savedAt: NOW - 11 * MIN }), "2026-12-27")).toBe(true);
    expect(check(saved({ savedAt: NOW + MIN }))).toBe(true);
  });
});

describe("keeping the copy up to date", () => {
  it("replaces the whole set, so corrections and removals reach the phone", async () => {
    kept = saved({ savedAt: 0, days: [day("2026-12-25"), day("2026-12-24")] });
    expect(await keep(answer(200, [day("2026-12-26")]))).toBe("saved");
    expect(kept).toEqual(saved());
  });

  it("downloads nothing while it is fresh, but follows a change of theme", async () => {
    kept = saved();
    const get = answer(200, []);
    expect(await keep(get, { prefs: { theme: "dark", textSize: "lg" } })).toBe("current");
    expect(get).not.toHaveBeenCalled();
    expect(kept).toMatchObject({ theme: "dark", textSize: "lg", savedAt: NOW });
  });

  it("keeps what it has when the server fails or the person is signed out", async () => {
    const before = (kept = saved({ savedAt: 0 }));
    for (const get of [answer(503), answer(401), vi.fn(async () => Promise.reject(new TypeError("offline")))]) {
      expect(await keep(get as ReturnType<typeof answer>)).toBe("failed");
      expect(kept).toEqual(before);
    }
  });

  it("saves nothing that arrives after signing out", async () => {
    const get = vi.fn(async () => {
      await forgetDevotionals(store);
      return new Response(JSON.stringify({ days: [day("2026-12-26")] }));
    });
    expect(await keep(get as unknown as ReturnType<typeof answer>)).toBe("failed");
    expect(kept).toBeNull();
  });
});

it("reads the day from a devotional's address only", () => {
  expect(dayFromPath("/app/devotional/2026-12-26")).toBe("2026-12-26");
  for (const path of ["/app", "/app/devotional", "/app/devotional/soon", "/app/me/2026-12-26"]) expect(dayFromPath(path)).toBeNull();
});
