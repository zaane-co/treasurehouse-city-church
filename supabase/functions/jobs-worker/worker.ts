// The jobs worker's logic (roadmap 0.16), kept free of Deno APIs so the unit tests can run it.
// index.ts is the Edge Function around it.

export type Job = {
  id: string;
  organization_id: string | null;
  kind: string;
  payload: Record<string, unknown>;
  attempts: number;
  max_attempts: number;
};

type RpcResult<T> = { data: T | null; error: { message: string } | null };
export type Db = { rpc: <T = unknown>(fn: string, args?: Record<string, unknown>) => PromiseLike<RpcResult<T>> };

/** Thrown by a handler when trying again can't help (bad payload): the job fails at once. */
export class PermanentError extends Error {}

export type Handler = (job: Job, db: Db) => Promise<unknown>;

/**
 * One handler per job kind. Each must be safe to run twice for the same job: a worker can stop
 * after the work is done but before it reports, and the job is then run again.
 */
export const handlers: Record<string, Handler> = {
  // The daily heartbeat: proves the runner fires at 00:00 Lagos time, once.
  "test.ping": async () => ({ pong: new Date().toISOString() }),
  housekeeping: async (_job, db) => {
    const { data, error } = await db.rpc("run_housekeeping");
    if (error) throw new Error(error.message);
    return data;
  },
};

/** Compares secrets in constant time, so the response time says nothing about the secret. */
export function sameSecret(given: string | null, expected: string | undefined) {
  if (!given || !expected) return false;
  const a = new TextEncoder().encode(given);
  const b = new TextEncoder().encode(expected);
  let diff = a.length ^ b.length;
  for (let i = 0; i < b.length; i++) diff |= (a[i] ?? 0) ^ b[i];
  return diff === 0;
}

/**
 * Claims and runs due jobs until none are left or the time budget is used up (an Edge Function
 * has a wall-clock limit; the next tick picks up the rest).
 */
export async function runDueJobs(
  db: Db,
  { budgetMs = 40_000, batch = 10, lease = 120, registry = handlers, now = () => Date.now() } = {},
) {
  const started = now();
  const summary = { done: 0, retried: 0, failed: 0 };
  while (now() - started < budgetMs) {
    const { data: jobs, error } = await db.rpc<Job[]>("claim_jobs", { p_limit: batch, p_lease_seconds: lease });
    if (error) throw new Error(`claim_jobs: ${error.message}`);
    if (!jobs?.length) break;
    for (const job of jobs) {
      const handler = registry[job.kind];
      let report: Record<string, unknown>;
      try {
        if (!handler) throw new PermanentError(`no handler for ${job.kind}`);
        const result = await handler(job, db);
        report = { p_id: job.id, p_ok: true, p_result: result ?? null };
      } catch (e) {
        const message = e instanceof Error ? e.message : String(e);
        report = { p_id: job.id, p_ok: false, p_error: message, p_retry: !(e instanceof PermanentError) };
      }
      const { data: status } = await db.rpc<string>("finish_job", report);
      if (status === "done") summary.done++;
      else if (status === "queued") summary.retried++;
      else if (status === "failed") summary.failed++;
    }
  }
  return summary;
}
