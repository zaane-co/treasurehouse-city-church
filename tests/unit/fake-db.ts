import { vi } from "vitest";

export type Op = { table: string; action: string; values?: unknown; filters: [string, ...unknown[]][] };

/**
 * A chainable stand-in for a Supabase client. Each call to from(table) records an Op; `answer`
 * decides what the chain resolves to, so tests can say "members returns this" and then check
 * what was inserted or updated.
 */
export function fakeDb(answer: (op: Op) => { data?: unknown; error?: unknown } = () => ({ data: null, error: null })) {
  const ops: Op[] = [];
  const from = vi.fn((table: string) => {
    const op: Op = { table, action: "select", filters: [] };
    ops.push(op);
    const result = () => Promise.resolve({ data: null, error: null, ...answer(op) });
    const chain: Record<string, unknown> = {};
    for (const action of ["select", "insert", "update", "upsert", "delete"]) {
      chain[action] = (values?: unknown) => {
        if (action !== "select" || op.action === "select") {
          if (action !== "select") op.action = action;
          if (values !== undefined && action !== "select") op.values = values;
        }
        return chain;
      };
    }
    for (const filter of ["eq", "neq", "in", "is", "or", "ilike", "gte", "lte", "lt", "gt", "order", "limit", "match"]) {
      chain[filter] = (...args: unknown[]) => {
        op.filters.push([filter, ...args]);
        return chain;
      };
    }
    chain.single = result;
    chain.maybeSingle = result;
    chain.then = (resolve: (v: unknown) => unknown, reject: (e: unknown) => unknown) => result().then(resolve, reject);
    return chain;
  });
  const rpc = vi.fn(async (fn: string, args?: unknown) => {
    const op: Op = { table: `rpc:${fn}`, action: "rpc", values: args, filters: [] };
    ops.push(op);
    return { data: null, error: null, ...answer(op) };
  });
  return { db: { from, rpc }, ops };
}
