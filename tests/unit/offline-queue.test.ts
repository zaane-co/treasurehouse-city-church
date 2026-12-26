import { describe, expect, it } from "vitest";
import { createQueue, memoryQueueStore, queueDbName, type SendResult } from "@/lib/offline-queue";

function setup() {
  let t = 1000;
  let n = 0;
  const queue = createQueue(memoryQueueStore(), { now: () => ++t, newId: () => `id-${++n}` });
  return queue;
}

describe("offline queue", () => {
  it("keeps changes until they are sent, oldest first", async () => {
    const q = setup();
    await q.enqueue("note", { text: "a" });
    await q.enqueue("note", { text: "b" });
    const seen: string[] = [];
    const report = await q.flush({
      note: async (p) => {
        seen.push((p as { text: string }).text);
        return "sent";
      },
    });
    expect(seen).toEqual(["a", "b"]);
    expect(report).toEqual({ sent: 2, rejected: [], waiting: 0 });
    expect(await q.pending()).toEqual([]);
  });

  it("stops at the first change that can't reach the server, so nothing overtakes it", async () => {
    const q = setup();
    await q.enqueue("note", "first");
    await q.enqueue("note", "second");
    const seen: unknown[] = [];
    const report = await q.flush({
      note: async (p) => {
        seen.push(p);
        throw new TypeError("Failed to fetch");
      },
    });
    expect(seen).toEqual(["first"]);
    expect(report.waiting).toBe(2);
    const left = await q.pending();
    expect(left.map((i) => i.payload)).toEqual(["first", "second"]);
    expect(left[0].attempts).toBe(1);
  });

  it("sends what was kept once the connection is back", async () => {
    const q = setup();
    await q.enqueue("note", "x");
    let online = false;
    const send = async (): Promise<SendResult> => (online ? "sent" : "retry");
    expect((await q.flush({ note: send })).waiting).toBe(1);
    online = true;
    expect((await q.flush({ note: send })).sent).toBe(1);
    expect(await q.pending()).toEqual([]);
  });

  it("drops a change the server refuses for good, and says why", async () => {
    const q = setup();
    await q.enqueue("details", { firstName: "" });
    const report = await q.flush({ details: async () => ({ rejected: "Enter your first name." }) });
    expect(report.rejected).toEqual([{ kind: "details", reason: "Enter your first name." }]);
    expect(await q.pending()).toEqual([]);
  });

  it("keeps only the newest version of latest-wins changes", async () => {
    const q = setup();
    await q.enqueue("details", { phone: "1" }, { latestWins: true });
    await q.enqueue("note", "keep me");
    await q.enqueue("details", { phone: "2" }, { latestWins: true });
    const left = await q.pending();
    expect(left.map((i) => i.payload)).toEqual(["keep me", { phone: "2" }]);
  });

  it("gives every change its own id, used as the idempotency key", async () => {
    const q = setup();
    const a = await q.enqueue("note", 1);
    const b = await q.enqueue("note", 2);
    const ids: string[] = [];
    await q.flush({ note: async (_p, id) => (ids.push(id), "sent") });
    expect(ids).toEqual([a.id, b.id]);
    expect(a.id).not.toBe(b.id);
  });

  it("leaves changes it has no sender for", async () => {
    const q = setup();
    await q.enqueue("future-kind", 1);
    const report = await q.flush({});
    expect(report.waiting).toBe(1);
    expect(await q.pending()).toHaveLength(1);
  });

  it("runs one flush at a time", async () => {
    const q = setup();
    await q.enqueue("note", 1);
    let calls = 0;
    const send = async (): Promise<SendResult> => (calls++, "sent");
    await Promise.all([q.flush({ note: send }), q.flush({ note: send })]);
    expect(calls).toBe(1);
  });

  it("keeps each account's queue in its own database", () => {
    expect(queueDbName("user-a")).not.toBe(queueDbName("user-b"));
  });
});
