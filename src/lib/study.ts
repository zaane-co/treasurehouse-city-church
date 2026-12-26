/**
 * Study tools (roadmap 1.7): highlights, bookmarks and private notes linked to a devotional's date.
 * The phone keeps them first (IndexedDB) and syncs with sync_study_items, where the latest edit
 * wins. Only their owner can read them. The database side is 20261226101700_study_tools.sql.
 */

export const studyKinds = ["highlight", "bookmark", "note"] as const;
export type StudyKind = (typeof studyKinds)[number];
export const highlightColors = ["yellow", "green", "blue", "pink", "purple"] as const;
export type HighlightColor = (typeof highlightColors)[number];

export type StudyItem = {
  /** Made on the phone (crypto.randomUUID()), so an item has the same id everywhere. */
  id: string;
  /** The devotional's Lagos date, YYYY-MM-DD. */
  devotional_date: string;
  kind: StudyKind;
  /** Where in the devotional: "memory_verse", "reading", "John 3:16", a character range... Up to 300 characters. */
  anchor?: string | null;
  /** The words highlighted, up to 2,000 characters. */
  quote?: string | null;
  /** The note itself, up to 10,000 characters. */
  note?: string | null;
  color?: HighlightColor | null;
  /** Send a deletion as deleted: true (with a new edited_at); it reaches the other phones. */
  deleted?: boolean;
  /** ISO time of the edit by the phone's clock. The latest wins; a time in the future counts as now. */
  edited_at: string;
};

export type SyncResult = {
  /** Keep this and send it next time, so only newer changes come back. */
  version: number;
  /** Everything of yours changed since `since`, deletion markers included, oldest change first. */
  items: (StudyItem & { version: number; deleted: boolean })[];
};

/** At most this many changes in one call; send more in turns. */
export const syncBatchSize = 200;

type Rpc = {
  rpc: (fn: string, args: Record<string, unknown>) => PromiseLike<{ data: unknown; error: { message: string } | null }>;
};

/**
 * Sends what changed on this phone and gets back what changed elsewhere. Throws when offline or
 * refused, so the phone keeps its changes and tries again later.
 */
export async function syncStudyItems(client: Rpc, changes: StudyItem[], since: number): Promise<SyncResult> {
  let result: SyncResult = { version: since, items: [] };
  const batches = changes.length ? Math.ceil(changes.length / syncBatchSize) : 1;
  for (let i = 0; i < batches; i++) {
    const { data, error } = await client.rpc("sync_study_items", {
      p_items: changes.slice(i * syncBatchSize, (i + 1) * syncBatchSize),
      p_since: since,
    });
    if (error) throw new Error(error.message);
    const answer = data as SyncResult;
    // Every call answers with all changes since `since`, so the last answer has them all.
    result = { version: Number(answer.version), items: answer.items ?? [] };
  }
  return result;
}
