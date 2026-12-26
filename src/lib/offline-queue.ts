/**
 * Changes made in the member app while offline wait here until they can be sent (roadmap 0.23,
 * P11, P25). The queue is sent when the app opens or the connection comes back; each item stays
 * "waiting to send" until the server confirms it, so nothing looks saved when it isn't.
 *
 * The storage is passed in: IndexedDB in the browser (idbQueueStore), a Map in tests.
 */

export type QueueItem = {
  /** Also the idempotency key the server can use to accept a submission only once (P11). */
  id: string;
  kind: string;
  payload: unknown;
  createdAt: number;
  attempts: number;
  lastError?: string;
};

export interface QueueStore {
  all(): Promise<QueueItem[]>;
  put(item: QueueItem): Promise<void>;
  remove(id: string): Promise<void>;
}

/** What sending one item came to. */
export type SendResult =
  | "sent" // the server has it: drop it from the queue
  | "retry" // couldn't reach the server: keep it, try again later
  | { rejected: string }; // the server refused it for good: drop it, and say why

export type Handlers = Record<string, (payload: unknown, id: string) => Promise<SendResult>>;

export type FlushReport = { sent: number; rejected: { kind: string; reason: string }[]; waiting: number };

export function createQueue(store: QueueStore, opts: { now?: () => number; newId?: () => string } = {}) {
  const now = opts.now ?? (() => Date.now());
  const newId = opts.newId ?? (() => crypto.randomUUID());
  let flushing: Promise<FlushReport> | null = null;

  async function ordered() {
    return (await store.all()).sort((a, b) => a.createdAt - b.createdAt || a.id.localeCompare(b.id));
  }

  return {
    /**
     * Adds a change. With `latestWins`, an older waiting change of the same kind is replaced,
     * for things like profile details where only the newest version matters (P11).
     */
    async enqueue(kind: string, payload: unknown, { latestWins = false } = {}): Promise<QueueItem> {
      if (latestWins) {
        for (const old of await store.all()) if (old.kind === kind) await store.remove(old.id);
      }
      const item: QueueItem = { id: newId(), kind, payload, createdAt: now(), attempts: 0 };
      await store.put(item);
      return item;
    },

    async pending(): Promise<QueueItem[]> {
      return ordered();
    },

    /**
     * Sends waiting items oldest first. Stops at the first one that can't reach the server, so
     * later changes never overtake earlier ones. Only one flush runs at a time.
     */
    flush(handlers: Handlers): Promise<FlushReport> {
      if (flushing) return flushing;
      flushing = (async () => {
        const report: FlushReport = { sent: 0, rejected: [], waiting: 0 };
        const items = await ordered();
        for (let i = 0; i < items.length; i++) {
          const item = items[i];
          const send = handlers[item.kind];
          if (!send) {
            // Written by an older or newer version of the app that this one can't send: leave it.
            report.waiting++;
            continue;
          }
          let result: SendResult;
          try {
            result = await send(item.payload, item.id);
          } catch (e) {
            result = "retry";
            item.lastError = e instanceof Error ? e.message : String(e);
          }
          if (result === "sent") {
            await store.remove(item.id);
            report.sent++;
          } else if (result === "retry") {
            await store.put({ ...item, attempts: item.attempts + 1 });
            report.waiting += items.length - i;
            break;
          } else {
            await store.remove(item.id);
            report.rejected.push({ kind: item.kind, reason: result.rejected });
          }
        }
        return report;
      })().finally(() => {
        flushing = null;
      });
      return flushing;
    },
  };
}

export type OfflineQueue = ReturnType<typeof createQueue>;

/** In-memory store, for tests and for browsers where IndexedDB is blocked. */
export function memoryQueueStore(): QueueStore {
  const items = new Map<string, QueueItem>();
  return {
    all: async () => [...items.values()].map((i) => ({ ...i })),
    put: async (item) => void items.set(item.id, { ...item }),
    remove: async (id) => void items.delete(id),
  };
}

/** One IndexedDB database per signed-in account, so one person's waiting changes never reach another's. */
export const queueDbName = (userId: string) => `thcc-queue-${userId}`;
const STORE = "items";

function request<T>(req: IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

export function idbQueueStore(userId: string): QueueStore {
  let db: Promise<IDBDatabase> | null = null;
  const open = () =>
    (db ??= new Promise((resolve, reject) => {
      const req = indexedDB.open(queueDbName(userId), 1);
      req.onupgradeneeded = () => req.result.createObjectStore(STORE, { keyPath: "id" });
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    }));
  const tx = async (mode: IDBTransactionMode) => (await open()).transaction(STORE, mode).objectStore(STORE);
  return {
    all: async () => request((await tx("readonly")).getAll() as IDBRequest<QueueItem[]>),
    put: async (item) => void (await request((await tx("readwrite")).put(item))),
    remove: async (id) => void (await request((await tx("readwrite")).delete(id))),
  };
}

/** Deletes every waiting change kept on this phone, for every account. Used on sign-out. */
export async function deleteAllQueues(knownUserIds: string[] = []) {
  if (typeof indexedDB === "undefined") return;
  const names = new Set(knownUserIds.map(queueDbName));
  try {
    for (const d of (await indexedDB.databases?.()) ?? []) if (d.name?.startsWith("thcc-queue-")) names.add(d.name);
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
