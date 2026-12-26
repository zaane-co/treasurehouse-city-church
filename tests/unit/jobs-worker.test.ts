import { describe, expect, it } from "vitest";
import {
  ARCHIVE_FILES_PER_RUN,
  PermanentError,
  archiveBody,
  handlers,
  runDueJobs,
  sameSecret,
  type Db,
  type Job,
} from "../../supabase/functions/jobs-worker/worker";

const job = (id: string, kind = "test.ping"): Job => ({
  id,
  organization_id: null,
  kind,
  payload: {},
  attempts: 1,
  max_attempts: 5,
});

/** A queue that hands out its batches in turn, and records what the worker reports. */
function fakeDb(batches: Job[][]) {
  const finished: Record<string, unknown>[] = [];
  const db: Db = {
    rpc: async <T,>(fn: string, args?: Record<string, unknown>) => {
      if (fn === "claim_jobs") return { data: (batches.shift() ?? []) as T, error: null };
      if (fn === "finish_job") {
        finished.push(args!);
        return { data: (args!.p_ok ? "done" : args!.p_retry ? "queued" : "failed") as T, error: null };
      }
      return { data: { jobs: 0 } as T, error: null };
    },
  };
  return { db, finished };
}

describe("the jobs worker", () => {
  it("runs every due job and reports each one", async () => {
    const { db, finished } = fakeDb([[job("1"), job("2")], [job("3", "housekeeping")]]);
    expect(await runDueJobs(db)).toEqual({ done: 3, retried: 0, failed: 0 });
    expect(finished.map((f) => f.p_id)).toEqual(["1", "2", "3"]);
    expect(finished[2]).toMatchObject({ p_ok: true, p_result: { jobs: 0 } });
  });

  it("puts a failed job back for a retry", async () => {
    const { db, finished } = fakeDb([[job("1", "flaky")]]);
    const registry = {
      flaky: async () => {
        throw new Error("network down");
      },
    };
    expect(await runDueJobs(db, { registry })).toEqual({ done: 0, retried: 1, failed: 0 });
    expect(finished[0]).toEqual({ p_id: "1", p_ok: false, p_error: "network down", p_retry: true });
  });

  it("fails a job that can never work, without retrying", async () => {
    const { db, finished } = fakeDb([[job("1", "nobody.handles"), job("2", "bad")]]);
    const registry = {
      bad: async () => {
        throw new PermanentError("no address");
      },
    };
    expect(await runDueJobs(db, { registry })).toEqual({ done: 0, retried: 0, failed: 2 });
    expect(finished.map((f) => f.p_retry)).toEqual([false, false]);
  });

  it("stops when its time is up and leaves the rest for the next tick", async () => {
    let clock = 0;
    const { db } = fakeDb([[job("1")], [job("2")], [job("3")]]);
    const registry = {
      "test.ping": async () => {
        clock += 30_000;
      },
    };
    expect(await runDueJobs(db, { registry, budgetMs: 40_000, now: () => clock })).toEqual({ done: 2, retried: 0, failed: 0 });
  });

  it("says when the queue can't be read", async () => {
    const db: Db = { rpc: async () => ({ data: null, error: { message: "only the server can run jobs" } }) };
    await expect(runDueJobs(db)).rejects.toThrow(/only the server/);
  });
});

describe("the worker's secret", () => {
  it("lets in only the exact secret", () => {
    expect(sameSecret("abc123", "abc123")).toBe(true);
    expect(sameSecret("abc124", "abc123")).toBe(false);
    expect(sameSecret("abc12", "abc123")).toBe(false);
    expect(sameSecret("abc1234", "abc123")).toBe(false);
    expect(sameSecret(null, "abc123")).toBe(false);
    expect(sameSecret("", "")).toBe(false);
    expect(sameSecret("abc", undefined)).toBe(false);
  });
});

describe("moving old usage events to R2", () => {
  const files = (n: number) =>
    Array.from({ length: n }, (_, i) => ({
      day: `2026-09-${String(i + 1).padStart(2, "0")}`,
      first_id: i * 10 + 1,
      last_id: i * 10 + 2,
      key: `analytics/2026/09/2026-09-${String(i + 1).padStart(2, "0")}-${i * 10 + 1}.ndjson.gz`,
      events: [{ id: i * 10 + 1, event: "app.opened" }, { id: i * 10 + 2, event: "devotional.opened" }],
    }));

  function archiveDb(queue: ReturnType<typeof files>) {
    const calls: { fn: string; args?: Record<string, unknown> }[] = [];
    const db: Db = {
      rpc: async <T,>(fn: string, args?: Record<string, unknown>) => {
        calls.push({ fn, args });
        if (fn === "analytics_archive_next") return { data: (queue[0] ?? null) as T, error: null };
        if (fn === "analytics_archive_done") {
          queue.shift();
          return { data: 2 as T, error: null };
        }
        return { data: null, error: null };
      },
    };
    return { db, calls };
  }
  const run = (db: Db, archive?: (key: string, body: Uint8Array<ArrayBuffer>) => Promise<void>) =>
    handlers["analytics.archive"](job("a", "analytics.archive"), { db, archive, fetch });

  it("does nothing until the private bucket is set up", async () => {
    const { db, calls } = archiveDb(files(2));
    expect(await run(db)).toEqual({ skipped: "no private bucket" });
    expect(calls).toEqual([]);
  });

  it("stores each file before its events are removed", async () => {
    const { db, calls } = archiveDb(files(2));
    const stored: string[] = [];
    const result = await run(db, async (key, body) => {
      stored.push(key);
      const text = await new Response(new Blob([body]).stream().pipeThrough(new DecompressionStream("gzip"))).text();
      expect(text.trim().split("\n").map((l) => JSON.parse(l).id)).toHaveLength(2);
    });
    expect(result).toEqual({ files: 2, events: 4, done: true });
    expect(stored).toEqual([files(2)[0].key, files(2)[1].key]);
    const done = calls.filter((c) => c.fn === "analytics_archive_done");
    expect(done[0].args).toMatchObject({ p_day: "2026-09-01", p_first_id: 1, p_last_id: 2, p_key: files(1)[0].key });
    expect(done[0].args!.p_bytes).toBeGreaterThan(0);
  });

  it("removes nothing when storing fails", async () => {
    const { db, calls } = archiveDb(files(1));
    await expect(run(db, async () => { throw new Error("R2 put failed: 500"); })).rejects.toThrow("R2 put failed");
    expect(calls.some((c) => c.fn === "analytics_archive_done")).toBe(false);
  });

  it("queues itself again when there is more than one run's worth", async () => {
    const { db, calls } = archiveDb(files(ARCHIVE_FILES_PER_RUN + 3));
    const result = await run(db, async () => {});
    expect(result).toEqual({ files: ARCHIVE_FILES_PER_RUN, events: ARCHIVE_FILES_PER_RUN * 2, done: false });
    const again = calls.find((c) => c.fn === "enqueue_job");
    expect(again?.args).toMatchObject({ p_kind: "analytics.archive", p_dedupe_key: `analytics.archive:after:${files(ARCHIVE_FILES_PER_RUN)[ARCHIVE_FILES_PER_RUN - 1].key}` });
  });

  it("writes one event per line", async () => {
    const body = await archiveBody([{ a: 1 }, { b: "two" }]);
    const text = await new Response(new Blob([body]).stream().pipeThrough(new DecompressionStream("gzip"))).text();
    expect(text).toBe('{"a":1}\n{"b":"two"}\n');
  });
});
