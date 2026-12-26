import type { DevotionalView } from "@/lib/devotional-view";
import type { TextSize, Theme } from "@/lib/member-prefs";

/**
 * Devotionals kept on the phone for reading with no connection (roadmap 1.6). The server only
 * ever sends days already released, so a day still to come can't be read here either. The whole
 * set is replaced each time: a devotional that was corrected or taken down changes here too.
 */
export type SavedDevotionals = {
  /** The login they were saved for. Readings finished offline wait in this account's queue. */
  userId: string;
  savedAt: number;
  /** Newest first. */
  days: DevotionalView[];
  /** Display settings: the offline page can't read them from the server. */
  theme: Theme;
  textSize: TextSize;
};

export type SavedPrefs = Pick<SavedDevotionals, "theme" | "textSize">;

export interface SavedStore {
  read(): Promise<SavedDevotionals | null>;
  write(saved: SavedDevotionals): Promise<void>;
  clear(): Promise<void>;
}

const MINUTE = 60_000;

/** Every 3 hours while the app is in use, or every 10 minutes while today's isn't here yet. */
export function needsRefresh(saved: SavedDevotionals | null, userId: string, today: string, now: number) {
  if (!saved || saved.userId !== userId) return true;
  const age = now - saved.savedAt;
  if (age < 0) return true; // the phone's clock was changed
  return age > (saved.days[0]?.date === today ? 180 : 10) * MINUTE;
}

// Goes up on sign-out, so a download that was under way isn't saved for the next person.
let cleared = 0;
export const timesCleared = () => cleared;

/** Brings the phone's copy up to date. On any failure the copy it already has stays. */
export async function keepDevotionals(
  store: SavedStore,
  { userId, prefs, today, now = Date.now(), fetch: get = fetch }: { userId: string; prefs: SavedPrefs; today: string; now?: number; fetch?: typeof fetch },
): Promise<"saved" | "current" | "failed"> {
  const started = cleared;
  try {
    const saved = await store.read();
    if (saved && !needsRefresh(saved, userId, today, now)) {
      if (saved.theme !== prefs.theme || saved.textSize !== prefs.textSize) await store.write({ ...saved, ...prefs });
      return "current";
    }
    const response = await get("/api/devotionals/recent", { cache: "no-store" });
    if (!response.ok) return "failed";
    const { days } = (await response.json()) as { days: DevotionalView[] };
    if (!Array.isArray(days) || started !== cleared) return "failed";
    await store.write({ userId, savedAt: now, days, ...prefs });
    return "saved";
  } catch {
    return "failed";
  }
}

/** Removes the copy from this phone, with the Bible books kept beside it. Used on sign-out. */
export async function forgetDevotionals(store: SavedStore = idbSavedStore()) {
  cleared++;
  await store.clear();
}

/** The day an app address is for: "/app/devotional/2026-12-26". Null for every other screen. */
export function dayFromPath(pathname: string) {
  return /^\/app\/devotional\/(\d{4}-\d{2}-\d{2})\/?$/.exec(pathname)?.[1] ?? null;
}

const DB = "thcc-devotionals";
const STORE = "saved";
const KEY = "current";

/** One request to the phone's IndexedDB. Opened and closed each time, so signing out can always clear it. */
export async function onPhone<T>(mode: IDBTransactionMode, work: (store: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  const db = await new Promise<IDBDatabase>((resolve, reject) => {
    const req = indexedDB.open(DB, 1);
    req.onupgradeneeded = () => req.result.createObjectStore(STORE);
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
  try {
    return await new Promise<T>((resolve, reject) => {
      const tx = db.transaction(STORE, mode);
      const req = work(tx.objectStore(STORE));
      tx.oncomplete = () => resolve(req.result);
      tx.onerror = tx.onabort = () => reject(tx.error);
    });
  } finally {
    db.close();
  }
}

export function idbSavedStore(): SavedStore {
  return {
    read: async () => ((await onPhone("readonly", (s) => s.get(KEY))) as SavedDevotionals | undefined) ?? null,
    write: async (saved) => void (await onPhone("readwrite", (s) => s.put(saved, KEY))),
    clear: async () => void (await onPhone("readwrite", (s) => s.clear())),
  };
}
