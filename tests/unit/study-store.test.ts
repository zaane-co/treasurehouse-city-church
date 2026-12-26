import { describe, expect, it } from "vitest";
import type { StudyItem, SyncResult } from "@/lib/study";
import {
  anchorString,
  createStudyStore,
  MAX_SYNC_CHANGES,
  marksFor,
  memoryStudyBackend,
  mergeIncoming,
  parseAnchor,
  segments,
  type LocalItem,
  type Mark,
} from "@/lib/study-store";

function clock(start = "2026-12-26T08:00:00.000Z") {
  let t = Date.parse(start);
  return () => new Date((t += 1000));
}

function ids() {
  let n = 0;
  return () => `id-${++n}`;
}

const item = (over: Partial<StudyItem> = {}): StudyItem => ({
  id: "a",
  devotional_date: "2026-12-26",
  kind: "note",
  note: "x",
  edited_at: "2026-12-26T08:00:00.000Z",
  ...over,
});

describe("mergeIncoming", () => {
  it("takes the server's copy unless this phone has a newer unsent edit", () => {
    const local = new Map<string, LocalItem>([
      ["a", { ...item({ id: "a", note: "mine", edited_at: "2026-12-26T09:00:00Z" }), dirty: true }],
      ["b", { ...item({ id: "b", note: "mine", edited_at: "2026-12-26T09:00:00Z" }), dirty: false }],
    ]);
    const merged = mergeIncoming(local, [
      item({ id: "a", note: "theirs", edited_at: "2026-12-26T08:30:00Z" }),
      item({ id: "b", note: "theirs", edited_at: "2026-12-26T08:30:00Z" }),
      item({ id: "c", note: "new" }),
    ]);
    expect(merged.map((m) => [m.id, m.note])).toEqual([
      ["b", "theirs"],
      ["c", "new"],
    ]);
    expect(merged.every((m) => m.dirty === false)).toBe(true);
  });
});

describe("study store", () => {
  it("keeps items on the phone and sends them on sync", async () => {
    const backend = memoryStudyBackend();
    const store = createStudyStore(backend, { now: clock(), newId: ids() });
    await store.save({ devotional_date: "2026-12-26", kind: "bookmark" });
    expect(await store.waiting()).toBe(1);

    let sent: StudyItem[] = [];
    const ok = await store.sync(async (changes, since) => {
      sent = changes;
      expect(since).toBe(0);
      return { version: 7, items: changes.map((c) => ({ ...c, version: 7, deleted: false })) };
    });
    expect(ok).toBe(true);
    expect(sent).toHaveLength(1);
    expect(sent[0]).not.toHaveProperty("dirty");
    expect(await store.waiting()).toBe(0);
    expect(await backend.version()).toBe(7);
  });

  it("sends at most MAX_SYNC_CHANGES at once, oldest first, and keeps the rest waiting", async () => {
    const store = createStudyStore(memoryStudyBackend(), { now: clock(), newId: ids() });
    for (let i = 0; i < MAX_SYNC_CHANGES + 5; i++) await store.save({ devotional_date: "2026-12-26", kind: "bookmark" });
    let sent: StudyItem[] = [];
    await store.sync(async (changes) => {
      sent = changes;
      return { version: 1, items: changes.map((c) => ({ ...c, version: 1, deleted: false })) };
    });
    expect(sent).toHaveLength(MAX_SYNC_CHANGES);
    expect(sent[0].id).toBe("id-1");
    expect(await store.waiting()).toBe(5);
  });

  it("keeps changes waiting when the server can't be reached", async () => {
    const store = createStudyStore(memoryStudyBackend(), { now: clock(), newId: ids() });
    await store.save({ devotional_date: "2026-12-26", kind: "note", note: "hello" });
    expect(await store.sync(async () => Promise.reject(new Error("offline")))).toBe(false);
    expect(await store.waiting()).toBe(1);
  });

  it("takes the server's time for a sent change (a phone clock running fast can't win forever)", async () => {
    const store = createStudyStore(memoryStudyBackend(), { now: () => new Date("2027-06-01T00:00:00Z"), newId: ids() });
    const saved = await store.save({ devotional_date: "2026-12-26", kind: "note", note: "hello" });
    await store.sync(async () => ({ version: 3, items: [{ ...saved, edited_at: "2026-12-26T10:00:00Z", version: 3, deleted: false }] }));
    expect(await store.waiting()).toBe(0);
    expect((await store.items())[0].edited_at).toBe("2026-12-26T10:00:00Z");
  });

  it("keeps an edit made while a sync was out", async () => {
    const store = createStudyStore(memoryStudyBackend(), { now: clock(), newId: ids() });
    const first = await store.save({ devotional_date: "2026-12-26", kind: "note", note: "one" });
    await store.sync(async (changes) => {
      await store.save({ ...first, note: "two" });
      return { version: 1, items: changes.map((c) => ({ ...c, version: 1, deleted: false })) };
    });
    expect((await store.items())[0].note).toBe("two");
    expect(await store.waiting()).toBe(1);
  });

  it("brings in items from another phone and drops deletions once the server has them", async () => {
    const backend = memoryStudyBackend();
    const store = createStudyStore(backend, { now: clock(), newId: ids() });
    const mine = await store.save({ devotional_date: "2026-12-26", kind: "bookmark" });
    await store.remove(mine.id);
    expect(await store.items()).toEqual([]);

    const fromElsewhere: SyncResult["items"] = [
      { ...item({ id: "far", note: "from my laptop" }), version: 4, deleted: false },
      { ...item({ id: mine.id, kind: "bookmark", note: null, edited_at: "2027-01-01T00:00:00Z" }), version: 4, deleted: true },
    ];
    await store.sync(async () => ({ version: 4, items: fromElsewhere }));
    expect((await store.items()).map((i) => i.id)).toEqual(["far"]);
    expect((await backend.all()).map((i) => i.id)).toEqual(["far"]);
  });

  it("lists only one day's live items when asked", async () => {
    const store = createStudyStore(memoryStudyBackend(), { now: clock(), newId: ids() });
    await store.save({ devotional_date: "2026-12-26", kind: "bookmark" });
    await store.save({ devotional_date: "2026-12-27", kind: "bookmark" });
    expect((await store.items("2026-12-27")).map((i) => i.devotional_date)).toEqual(["2026-12-27"]);
  });

  it("tells listeners when something changes", async () => {
    const store = createStudyStore(memoryStudyBackend(), { now: clock(), newId: ids() });
    let calls = 0;
    const stop = store.subscribe(() => calls++);
    await store.save({ devotional_date: "2026-12-26", kind: "bookmark" });
    stop();
    await store.save({ devotional_date: "2026-12-26", kind: "bookmark" });
    expect(calls).toBe(1);
  });
});

describe("anchors", () => {
  it("round-trips and refuses nonsense", () => {
    expect(parseAnchor(anchorString({ block: "body-2", start: 4, end: 19 }))).toEqual({ block: "body-2", start: 4, end: 19 });
    expect(parseAnchor("verse:0-10")).toEqual({ block: "verse", start: 0, end: 10 });
    expect(parseAnchor("body-2:9-3")).toBeNull();
    expect(parseAnchor("day")).toBeNull();
    expect(parseAnchor(null)).toBeNull();
  });
});

describe("marksFor", () => {
  const text = "Be still, and know that I am God.";
  const hl = (over: Partial<StudyItem>) => item({ kind: "highlight", color: "green", note: null, ...over });

  it("places a highlight where it was made", () => {
    const marks = marksFor("verse", text, [hl({ anchor: "verse:14-22", quote: "know tha" })]);
    expect(marks).toEqual([expect.objectContaining({ start: 14, end: 22, color: "green", hasNote: false })]);
  });

  it("finds the words again if the text moved, and drops them if they're gone", () => {
    const moved = marksFor("verse", text, [hl({ anchor: "verse:0-8", quote: "I am God" })]);
    expect(moved[0]).toMatchObject({ start: 24, end: 32 });
    expect(marksFor("verse", text, [hl({ anchor: "verse:0-8", quote: "Selah" })])).toEqual([]);
  });

  it("ignores other blocks, other kinds and deleted items", () => {
    expect(
      marksFor("verse", text, [
        hl({ anchor: "body-0:0-2", quote: "Be" }),
        item({ kind: "note", anchor: "verse:0-2", quote: "Be" }),
        hl({ anchor: "verse:0-2", quote: "Be", deleted: true }),
      ]),
    ).toEqual([]);
  });
});

describe("segments", () => {
  const mark = (id: string, start: number, end: number, edited_at = "2026-12-26T08:00:00Z"): Mark => ({
    id,
    start,
    end,
    color: "yellow",
    edited_at,
    hasNote: false,
  });

  it("returns the whole text when nothing is highlighted", () => {
    expect(segments("abc", [])).toEqual([{ start: 0, end: 3, text: "abc", mark: undefined }]);
  });

  it("splits around a highlight and joins back to the text", () => {
    const s = segments("hello world", [mark("a", 6, 11)]);
    expect(s.map((x) => [x.text, x.mark?.id])).toEqual([
      ["hello ", undefined],
      ["world", "a"],
    ]);
    expect(s.map((x) => x.text).join("")).toBe("hello world");
  });

  it("shows the latest highlight where two overlap", () => {
    const s = segments("abcdefgh", [mark("old", 0, 6, "2026-12-26T08:00:00Z"), mark("new", 4, 8, "2026-12-26T09:00:00Z")]);
    expect(s.map((x) => [x.text, x.mark?.id])).toEqual([
      ["abcd", "old"],
      ["efgh", "new"],
    ]);
  });
});
