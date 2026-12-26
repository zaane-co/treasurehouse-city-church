import type { HighlightColor, StudyItem, SyncResult } from "@/lib/study";

/**
 * The phone's copy of a member's highlights, bookmarks and notes (roadmap 1.7). Every change is
 * kept here first, marked `dirty`, and sent by `sync`; what comes back is merged, latest edit
 * wins. The storage is passed in: IndexedDB in the browser (idbStudyBackend), a Map in tests.
 */

export type LocalItem = StudyItem & { dirty?: boolean };

/** At most this many changes go in one sync, oldest first; the rest go next time. */
export const MAX_SYNC_CHANGES = 1000;

export interface StudyBackend {
  all(): Promise<LocalItem[]>;
  put(items: LocalItem[]): Promise<void>;
  remove(ids: string[]): Promise<void>;
  version(): Promise<number>;
  setVersion(v: number): Promise<void>;
}

const time = (iso: string) => {
  const t = Date.parse(iso);
  return Number.isNaN(t) ? 0 : t;
};

/**
 * What the phone should hold after the server's answer. A change made here that is newer than
 * the server's copy, and not yet sent, is kept; everything else takes the server's version.
 */
export function mergeIncoming(local: Map<string, LocalItem>, incoming: StudyItem[]): LocalItem[] {
  const out: LocalItem[] = [];
  for (const item of incoming) {
    const mine = local.get(item.id);
    if (mine?.dirty && time(mine.edited_at) > time(item.edited_at)) continue;
    out.push({ ...stripVersion(item), dirty: false });
  }
  return out;
}

function stripVersion(item: StudyItem & { version?: number }): StudyItem {
  const { version: _version, ...rest } = item;
  void _version;
  return rest;
}

export function createStudyStore(backend: StudyBackend, opts: { now?: () => Date; newId?: () => string } = {}) {
  const now = opts.now ?? (() => new Date());
  const newId = opts.newId ?? (() => crypto.randomUUID());
  const listeners = new Set<() => void>();
  const changed = () => listeners.forEach((l) => l());
  let syncing: Promise<boolean> | null = null;

  return {
    subscribe(listener: () => void) {
      listeners.add(listener);
      return () => void listeners.delete(listener);
    },

    /** Every live item (deleted ones left out), optionally for one date. */
    async items(date?: string): Promise<StudyItem[]> {
      return (await backend.all())
        .filter((i) => !i.deleted && (!date || i.devotional_date === date))
        .map(({ dirty: _dirty, ...rest }) => (void _dirty, rest));
    },

    /** Adds an item or saves an edit to one. */
    async save(item: Omit<StudyItem, "id" | "edited_at"> & { id?: string }): Promise<StudyItem> {
      const saved: LocalItem = { ...item, id: item.id ?? newId(), deleted: false, edited_at: now().toISOString(), dirty: true };
      await backend.put([saved]);
      changed();
      const { dirty: _dirty, ...rest } = saved;
      void _dirty;
      return rest;
    },

    /** Deletes an item here at once; the deletion reaches other phones with the next sync. */
    async remove(id: string): Promise<void> {
      const existing = (await backend.all()).find((i) => i.id === id);
      if (!existing) return;
      await backend.put([{ ...existing, deleted: true, edited_at: now().toISOString(), dirty: true }]);
      changed();
    },

    async waiting(): Promise<number> {
      return (await backend.all()).filter((i) => i.dirty).length;
    },

    /**
     * Sends what changed here and takes in what changed elsewhere. Returns false when it
     * couldn't reach the server: the changes stay marked and go next time. One sync at a time.
     */
    sync(send: (changes: StudyItem[], since: number) => Promise<SyncResult>): Promise<boolean> {
      if (syncing) return syncing;
      syncing = (async () => {
        const all = await backend.all();
        const dirty = all
          .filter((i) => i.dirty)
          .sort((a, b) => a.edited_at.localeCompare(b.edited_at))
          .slice(0, MAX_SYNC_CHANGES);
        const sentAt = new Map(dirty.map((i) => [i.id, i.edited_at]));
        let result: SyncResult;
        try {
          result = await send(
            dirty.map(({ dirty: _dirty, ...rest }) => (void _dirty, rest)),
            await backend.version(),
          );
        } catch {
          return false;
        }
        // Read again: something may have been edited while the request was out.
        const latest = new Map((await backend.all()).map((i) => [i.id, i]));
        // A change that went out and wasn't edited again since is now safely on the server, and
        // the server's copy of it wins (its clock may have corrected a phone that runs fast).
        const settled: LocalItem[] = [];
        for (const [id, editedAt] of sentAt) {
          const item = latest.get(id);
          if (item?.dirty && item.edited_at === editedAt) {
            const clean = { ...item, dirty: false };
            latest.set(id, clean);
            settled.push(clean);
          }
        }
        const merged = mergeIncoming(latest, result.items);
        const mergedIds = new Set(merged.map((m) => m.id));
        settled.splice(0, settled.length, ...settled.filter((i) => !mergedIds.has(i.id)));
        const keep = [...merged, ...settled];
        // Deleted items the server knows about are only clutter here.
        const gone = keep.filter((i) => i.deleted && !i.dirty).map((i) => i.id);
        await backend.put(keep.filter((i) => !(i.deleted && !i.dirty)));
        if (gone.length) await backend.remove(gone);
        await backend.setVersion(result.version);
        if (keep.length) changed();
        return true;
      })().finally(() => {
        syncing = null;
      });
      return syncing;
    },
  };
}

export type StudyStore = ReturnType<typeof createStudyStore>;

/** In-memory backend, for tests and for browsers where IndexedDB is blocked. */
export function memoryStudyBackend(): StudyBackend {
  const items = new Map<string, LocalItem>();
  let version = 0;
  return {
    all: async () => [...items.values()].map((i) => ({ ...i })),
    put: async (list) => list.forEach((i) => items.set(i.id, { ...i })),
    remove: async (ids) => ids.forEach((id) => items.delete(id)),
    version: async () => version,
    setVersion: async (v) => void (version = v),
  };
}

/** One database per account, so one member's notes never show for another on a shared phone. */
export const studyDbName = (userId: string) => `thcc-study-${userId}`;

function request<T>(req: IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

export function idbStudyBackend(userId: string): StudyBackend {
  let db: Promise<IDBDatabase> | null = null;
  const open = () =>
    (db ??= new Promise((resolve, reject) => {
      const req = indexedDB.open(studyDbName(userId), 1);
      req.onupgradeneeded = () => {
        req.result.createObjectStore("items", { keyPath: "id" });
        req.result.createObjectStore("meta");
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    }));
  const store = async (name: "items" | "meta", mode: IDBTransactionMode) => (await open()).transaction(name, mode).objectStore(name);
  const done = (tx: IDBTransaction) =>
    new Promise<void>((resolve, reject) => {
      tx.oncomplete = () => resolve();
      tx.onerror = tx.onabort = () => reject(tx.error);
    });
  return {
    all: async () => request((await store("items", "readonly")).getAll() as IDBRequest<LocalItem[]>),
    put: async (list) => {
      if (!list.length) return;
      const s = await store("items", "readwrite");
      list.forEach((i) => s.put(i));
      await done(s.transaction);
    },
    remove: async (ids) => {
      if (!ids.length) return;
      const s = await store("items", "readwrite");
      ids.forEach((id) => s.delete(id));
      await done(s.transaction);
    },
    version: async () => Number((await request((await store("meta", "readonly")).get("version"))) ?? 0),
    setVersion: async (v) => void (await request((await store("meta", "readwrite")).put(v, "version"))),
  };
}

/** Deletes every account's study copy on this phone. Used on sign-out; the server keeps them. */
export async function deleteAllStudyData(knownUserIds: string[] = []) {
  if (typeof indexedDB === "undefined") return;
  const names = new Set(knownUserIds.map(studyDbName));
  try {
    for (const d of (await indexedDB.databases?.()) ?? []) if (d.name?.startsWith("thcc-study-")) names.add(d.name);
  } catch {
    // databases() isn't available everywhere; the known names are still deleted.
  }
  await Promise.all(
    [...names].map(
      (name) =>
        new Promise<void>((resolve) => {
          const req = indexedDB.deleteDatabase(name);
          req.onsuccess = req.onerror = req.onblocked = () => resolve();
        }),
    ),
  );
}

/* ---------- Highlights inside the text ---------- */

/** Where a highlight sits: a block of the devotional ("body-2") and a range of characters in it. */
export type Anchor = { block: string; start: number; end: number };

export const anchorString = (a: Anchor) => `${a.block}:${a.start}-${a.end}`;

export function parseAnchor(value: string | null | undefined): Anchor | null {
  const m = /^([a-z]+(?:-\d+)?):(\d+)-(\d+)$/.exec(value ?? "");
  if (!m) return null;
  const start = Number(m[2]);
  const end = Number(m[3]);
  return end > start ? { block: m[1], start, end } : null;
}

export type Mark = { id: string; start: number; end: number; color: HighlightColor; edited_at: string; hasNote: boolean };

/**
 * The highlights that belong in one block of text, at the right place. If the devotional was
 * edited after the member highlighted it, the words are looked for again; a highlight whose words
 * are gone is left out here (it still shows in the member's list).
 */
export function marksFor(block: string, text: string, items: StudyItem[]): Mark[] {
  const marks: Mark[] = [];
  for (const item of items) {
    if (item.kind !== "highlight" || item.deleted) continue;
    const a = parseAnchor(item.anchor);
    if (!a || a.block !== block) continue;
    let { start, end } = a;
    const quote = item.quote ?? "";
    if (text.slice(start, end) !== quote) {
      const found = quote ? text.indexOf(quote) : -1;
      if (found < 0) continue;
      start = found;
      end = found + quote.length;
    }
    marks.push({ id: item.id, start, end, color: item.color ?? "yellow", edited_at: item.edited_at, hasNote: Boolean(item.note?.trim()) });
  }
  return marks;
}

export type Segment = { start: number; end: number; text: string; mark?: Mark };

/** Splits text into plain and highlighted runs. Where highlights overlap, the latest edit shows. */
export function segments(text: string, marks: Mark[]): Segment[] {
  const cuts = new Set([0, text.length]);
  for (const m of marks) {
    cuts.add(Math.max(0, Math.min(text.length, m.start)));
    cuts.add(Math.max(0, Math.min(text.length, m.end)));
  }
  const points = [...cuts].sort((a, b) => a - b);
  const out: Segment[] = [];
  for (let i = 0; i < points.length - 1; i++) {
    const start = points[i];
    const end = points[i + 1];
    if (end <= start) continue;
    const covering = marks.filter((m) => m.start <= start && m.end >= end);
    const mark = covering.sort((a, b) => time(b.edited_at) - time(a.edited_at))[0];
    const prev = out.at(-1);
    if (prev && prev.mark?.id === mark?.id) {
      prev.end = end;
      prev.text = text.slice(prev.start, end);
    } else {
      out.push({ start, end, text: text.slice(start, end), mark });
    }
  }
  return out;
}
