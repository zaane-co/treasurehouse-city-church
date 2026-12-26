import { beforeEach, describe, expect, it, vi } from "vitest";
import { createQueue, memoryQueueStore } from "@/lib/offline-queue";
import { noStreak, parseStreak, readingSeconds, streakLabel } from "@/lib/streak";
import { fakeDb } from "./fake-db";

const state = vi.hoisted(() => ({ db: null as unknown }));
vi.mock("@/lib/supabase/server", () => ({ createClient: async () => state.db }));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
const { finishDevotional } = await import("@/lib/streak-actions");
const { readingStreak } = await import("@/app/app/streak");

const ID = "de000000-0000-4000-8000-000000000001";
const AT = "2026-12-26T05:10:00.000Z";
const saved = { current: 5, longest: 12, read_today: true, days: ["2026-12-25", "2026-12-26"] };

let ops: ReturnType<typeof fakeDb>["ops"];
const use = (answer?: Parameters<typeof fakeDb>[0]) => {
  const fake = fakeDb(answer);
  state.db = fake.db;
  ops = fake.ops;
};
beforeEach(() => use(() => ({ data: saved })));

describe("the streak shown", () => {
  it("reads what the database returns", () => {
    expect(parseStreak(saved)).toEqual({ current: 5, longest: 12, readToday: true, days: ["2026-12-25", "2026-12-26"] });
  });

  it("is none for anything unexpected", () => {
    for (const bad of [null, undefined, "5", { current: -1, longest: 2.5, days: "x" }]) expect(parseStreak(bad)).toEqual(noStreak);
    expect(parseStreak({ days: ["2026-12-25", "soon", 4] }).days).toEqual(["2026-12-25"]);
  });

  it("is none, not an error, when it can't be read", async () => {
    use(() => ({ error: { message: "down" } }));
    expect(await readingStreak()).toEqual(noStreak);
  });

  it("is worded for one day and for more", () => {
    expect([1, 2, 30].map(streakLabel)).toEqual(["1 day", "2 days in a row", "30 days in a row"]);
  });

  it("needs a fair reading time before the end counts by itself", () => {
    expect([0, 1, 4].map(readingSeconds)).toEqual([15, 15, 60]);
  });
});

describe("finishing a devotional", () => {
  it("sends the time it was finished and returns the new streak", async () => {
    expect(await finishDevotional(ID, AT)).toMatchObject({ ok: true, streak: { current: 5, readToday: true } });
    expect(ops[0]).toMatchObject({ table: "rpc:finish_devotional", values: { p_devotional_id: ID, p_at: AT } });
  });

  it("refuses anything that isn't a devotional and a time", async () => {
    for (const [id, at] of [["x", AT], [ID, "yesterday"], [ID, undefined as unknown as string]]) {
      expect(await finishDevotional(id, at)).toMatchObject({ ok: false, retryable: false });
    }
    expect(ops).toHaveLength(0);
  });

  it("gives up only when the database refused it", async () => {
    for (const [code, retryable] of [["P0002", false], ["22023", false], ["42501", true], ["", true]] as const) {
      use(() => ({ error: { code, message: "no" } }));
      expect(await finishDevotional(ID, AT), code).toMatchObject({ ok: false, retryable });
    }
  });

  it("keeps the day it was read when it is sent later", async () => {
    const queue = createQueue(memoryQueueStore());
    await queue.enqueue("devotional-finished", { devotionalId: ID, at: AT });
    const send = async (payload: unknown) => {
      const p = payload as { devotionalId: string; at: string };
      const r = await finishDevotional(p.devotionalId, p.at);
      return r.ok ? ("sent" as const) : r.retryable ? ("retry" as const) : { rejected: r.message };
    };
    use(() => ({ error: { code: "", message: "offline" } }));
    expect(await queue.flush({ "devotional-finished": send })).toMatchObject({ sent: 0, waiting: 1 });
    use(() => ({ data: saved }));
    expect(await queue.flush({ "devotional-finished": send })).toMatchObject({ sent: 1, waiting: 0 });
    expect(ops[0].values).toMatchObject({ p_at: AT });
  });
});
