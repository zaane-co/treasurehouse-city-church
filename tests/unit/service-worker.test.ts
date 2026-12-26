import { readFileSync } from "node:fs";
import { runInNewContext } from "node:vm";
import { beforeEach, describe, expect, it } from "vitest";

// Runs public/sw.js against fake requests to check what it may answer and what it may store.
// The rule that matters: member pages hold personal data and are never put in the cache.

type Handler = (event: unknown) => void;
const source = readFileSync("public/sw.js", "utf8");
const ORIGIN = "https://thcc.example";

let listeners: Record<string, Handler>;
let stored: string[];
let network: "up" | "down";

function load() {
  listeners = {};
  stored = [];
  const cache = {
    match: async () => undefined,
    put: async (req: { url: string }) => void stored.push(new URL(req.url).pathname),
    keys: async () => [],
    delete: async () => true,
    addAll: async () => undefined,
  };
  runInNewContext(source, {
    self: {
      location: { origin: ORIGIN },
      addEventListener: (type: string, fn: Handler) => (listeners[type] = fn),
      clients: { claim: async () => undefined },
      skipWaiting: async () => undefined,
    },
    caches: { open: async () => cache, match: async () => undefined, keys: async () => [], delete: async () => true },
    fetch: async () => {
      if (network === "down") throw new TypeError("offline");
      return { ok: true, type: "basic", clone() { return this; } };
    },
    Response: class {
      status: number;
      constructor(_body: string, init: { status: number }) {
        this.status = init.status;
      }
    },
    URL,
    Promise,
  });
}

/** Sends a request through the worker; returns whether it answered and what it answered with. */
async function send(path: string, opts: { method?: string; mode?: string; origin?: string } = {}) {
  let answer: Promise<unknown> | undefined;
  listeners.fetch({
    request: { url: `${opts.origin ?? ORIGIN}${path}`, method: opts.method ?? "GET", mode: opts.mode ?? "no-cors" },
    respondWith: (p: Promise<unknown>) => (answer = p),
  });
  return { handled: answer !== undefined, response: answer ? await answer : undefined };
}

beforeEach(() => {
  network = "up";
  load();
});

describe("service worker", () => {
  it("stores build files and icons", async () => {
    await send("/_next/static/chunks/main.js");
    await send("/icons/icon-192.png");
    expect(stored).toEqual(["/_next/static/chunks/main.js", "/icons/icon-192.png"]);
  });

  it("never stores a member page, online or offline", async () => {
    for (const path of ["/app", "/app/me", "/app/me/details"]) {
      await send(path, { mode: "navigate" });
    }
    network = "down";
    await send("/app/me", { mode: "navigate" });
    expect(stored).toEqual([]);
  });

  it("answers an offline member screen with the offline page instead of failing", async () => {
    network = "down";
    const { handled, response } = await send("/app", { mode: "navigate" });
    expect(handled).toBe(true);
    expect((response as { status: number }).status).toBe(503);
  });

  it("leaves sign-in, staff, auth, API, forms and data requests alone", async () => {
    for (const path of ["/login", "/signup", "/admin", "/admin/finance", "/auth/member/callback", "/api/resend/webhook", "/f/abc", "/app?_rsc=1"]) {
      const mode = path.includes("_rsc") ? "cors" : "navigate";
      expect((await send(path, { mode })).handled, path).toBe(false);
    }
    expect(stored).toEqual([]);
  });

  it("leaves other methods and other sites alone", async () => {
    expect((await send("/app", { method: "POST", mode: "navigate" })).handled).toBe(false);
    expect((await send("/_next/static/x.js", { origin: "https://project.supabase.co" })).handled).toBe(false);
    expect(stored).toEqual([]);
  });
});
