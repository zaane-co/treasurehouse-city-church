import { beforeEach, describe, expect, it, vi } from "vitest";
import type { Verse } from "@/lib/bible/passage";
import { keepBooks, passagesOnPhone, type BookStore } from "@/lib/saved-books";
import { forgetDevotionals } from "@/lib/saved-devotionals";

let shelf: Map<string, Verse[]>;
const store: BookStore = {
  keys: async () => [...shelf.keys()],
  get: async (key) => shelf.get(key) ?? null,
  put: async (key, verses) => void shelf.set(key, verses),
  remove: async (key) => void shelf.delete(key),
};
const verse = (chapter: number, n: number): Verse => ({ chapter, verse: n, text: `${chapter}:${n}` });
const server = () => vi.fn(async (url: string) => new Response(JSON.stringify({ verses: [verse(1, 1)] }), { status: url ? 200 : 500 }));
const day = (date: string, reading?: string, reference?: string) => ({ date, reading, keyVerse: reference ? { text: "", reference } : undefined });
const keep = (days: ReturnType<typeof day>[], get: unknown, over = {}) =>
  keepBooks(store, { days, today: "2026-12-26", translation: "kjv", fetch: get as typeof fetch, ...over });
const asked = (get: ReturnType<typeof server>) => get.mock.calls.map(([url]) => url.replace("/api/bible/", ""));

beforeEach(() => {
  shelf = new Map();
});

describe("keeping this week's Bible books (1.5)", () => {
  it("fetches the key verse's and the reading's books once each, the reader's translation first", async () => {
    const get = server();
    await keep([day("2026-12-26", "John 3:1-21; Ps 23", "Jn 3:16"), day("2026-12-25", "Luke 2")], get, { translation: "web" });
    expect(asked(get)).toEqual(["web/John", "web/Ps", "web/Luke", "kjv/John", "kjv/Ps", "kjv/Luke"]);
    await keep([day("2026-12-26", "John 3:1-21; Ps 23", "Jn 3:16"), day("2026-12-25", "Luke 2")], get, { translation: "web" });
    expect(get).toHaveBeenCalledTimes(6);
  });

  it("fetches only the reader's translation with Data Saver on", async () => {
    const get = server();
    await keep([day("2026-12-26", "Luke 2")], get, { saveData: true });
    expect(asked(get)).toEqual(["kjv/Luke"]);
  });

  it("fetches the last seven days only, and keeps a book until no saved day reads from it", async () => {
    for (const key of ["kjv/Gen", "web/Gen", "kjv/Mark"]) shelf.set(key, [verse(1, 1)]);
    const get = server();
    await keep([day("2026-12-20", "Luke 2"), day("2026-12-19", "Gen 1"), day("2026-12-18", "Acts 2")], get);
    expect(asked(get)).toEqual(["kjv/Luke", "web/Luke"]);
    expect([...shelf.keys()].sort()).toEqual(["kjv/Gen", "kjv/Luke", "web/Gen", "web/Luke"]);
  });

  it("saves no failed or empty answer, and tries those again next time", async () => {
    const days = [day("2026-12-26", "Luke 2")];
    await keep(days, async () => new Response(null, { status: 503 }));
    await keep(days, async () => new Response(JSON.stringify({ verses: [] })));
    await expect(keep(days, async () => Promise.reject(new TypeError("offline")))).rejects.toThrow("offline");
    expect(shelf.size).toBe(0);
    await keep(days, server());
    expect(shelf.size).toBe(2);
  });

  it("saves nothing that arrives after signing out", async () => {
    await keep([day("2026-12-26", "Luke 2")], async () => {
      await forgetDevotionals({ read: async () => null, write: async () => {}, clear: async () => shelf.clear() });
      return new Response(JSON.stringify({ verses: [verse(1, 1)] }));
    });
    expect(shelf.size).toBe(0);
  });
});

describe("opening a passage from the phone", () => {
  it("picks the verses out of the saved book", async () => {
    shelf.set("kjv/John", [verse(3, 15), verse(3, 16), verse(3, 17), verse(3, 18)]);
    const [passage] = (await passagesOnPhone(store, "kjv", "Jn 3:16-17"))!;
    expect(passage).toMatchObject({ title: "John 3:16–17", translation: "kjv" });
    expect(passage.verses.map((v) => v.text)).toEqual(["3:16", "3:17"]);
  });

  it("is null when any part, or that translation, isn't there, or storage is blocked", async () => {
    shelf.set("kjv/John", [verse(3, 16)]);
    expect(await passagesOnPhone(store, "kjv", "Jn 3:16; Ps 23")).toBeNull();
    expect(await passagesOnPhone(store, "web", "Jn 3:16")).toBeNull();
    expect(await passagesOnPhone(store, "kjv", "not a reference")).toBeNull();
    expect(await passagesOnPhone({ ...store, get: async () => Promise.reject(new Error("blocked")) }, "kjv", "Jn 3:16")).toBeNull();
  });
});
