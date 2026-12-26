import { describe, expect, it } from "vitest";
import { syncStudyItems, type StudyItem } from "@/lib/study";

const item = (n: number): StudyItem => ({
  id: `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`,
  devotional_date: "2026-12-24",
  kind: "bookmark",
  edited_at: "2026-12-24T07:00:00Z",
});

describe("syncing study tools (1.7)", () => {
  it("sends changes in turns of 200 and keeps the last answer", async () => {
    const calls: unknown[][] = [];
    const client = {
      rpc: (_fn: string, args: Record<string, unknown>) => {
        calls.push(args.p_items as unknown[]);
        return Promise.resolve({ data: { version: 10 + calls.length, items: [{ ...item(1), version: 9, deleted: false }] }, error: null });
      },
    };
    const result = await syncStudyItems(client, Array.from({ length: 450 }, (_, i) => item(i)), 5);
    expect(calls.map((c) => c.length)).toEqual([200, 200, 50]);
    expect(result.version).toBe(13);
    expect(result.items).toHaveLength(1);
  });

  it("still asks once when nothing changed here", async () => {
    let asked = 0;
    const client = { rpc: () => (asked++, Promise.resolve({ data: { version: 3, items: [] }, error: null })) };
    expect(await syncStudyItems(client, [], 3)).toEqual({ version: 3, items: [] });
    expect(asked).toBe(1);
  });

  it("throws when the sync fails, so the phone keeps its changes", async () => {
    const client = { rpc: () => Promise.resolve({ data: null, error: { message: "sign in first" } }) };
    await expect(syncStudyItems(client, [item(1)], 0)).rejects.toThrow("sign in first");
  });
});
