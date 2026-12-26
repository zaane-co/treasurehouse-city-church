import { describe, expect, it } from "vitest";
import { PermanentError, runDueJobs, sameSecret, type Db, type Job } from "../../supabase/functions/jobs-worker/worker";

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
