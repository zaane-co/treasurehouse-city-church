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
let shown: { title: string; options: { body: string; tag?: string; data: { url: string } } }[];
let opened: string[];
let focused: string[];
let windows: { url: string; focus: () => Promise<void> }[];

function load() {
  listeners = {};
  stored = [];
  shown = [];
  opened = [];
  focused = [];
  windows = [];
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
      clients: {
        claim: async () => undefined,
        matchAll: async () => windows,
        openWindow: async (path: string) => void opened.push(path),
      },
      registration: {
        showNotification: async (title: string, options: (typeof shown)[number]["options"]) =>
          void shown.push({ title, options }),
      },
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

/** Delivers a push message; `body` is what the server sent, or a function that throws like bad JSON. */
async function push(body: unknown) {
  let done: Promise<unknown> = Promise.resolve();
  const data =
    body === undefined
      ? null
      : {
          json: () => {
            if (body instanceof Error) throw body;
            return body;
          },
        };
  listeners.push({ data, waitUntil: (p: Promise<unknown>) => (done = p) });
  await done;
  return shown.at(-1)!;
}

async function tap(url: unknown) {
  let done: Promise<unknown> = Promise.resolve();
  let closed = false;
  listeners.notificationclick({
    notification: { data: { url }, close: () => (closed = true) },
    waitUntil: (p: Promise<unknown>) => (done = p),
  });
  await done;
  return closed;
}

describe("push notifications", () => {
  it("shows the title, body and tag the server sent", async () => {
    const n = await push({ title: "Live now", body: "Sunday service has started", url: "/app/media", tag: "live" });
    expect(n.title).toBe("Live now");
    expect(n.options.body).toBe("Sunday service has started");
    expect(n.options.tag).toBe("live");
    expect(n.options.data.url).toBe("/app/media");
  });

  it("still shows something when the message is empty or not JSON", async () => {
    expect((await push(undefined)).title).toBe("Treasurehouse");
    expect((await push(new SyntaxError("bad json"))).title).toBe("Treasurehouse");
    expect((await push("just text")).options.data.url).toBe("/app");
  });

  it("only ever links to this site", async () => {
    for (const url of ["https://evil.example/x", "//evil.example/x", "javascript:alert(1)", "app/me", 42, null]) {
      expect((await push({ title: "x", url })).options.data.url, String(url)).toBe("/app");
    }
  });

  it("cuts very long text", async () => {
    const n = await push({ title: "t".repeat(500), body: "b".repeat(1000) });
    expect(n.title).toHaveLength(100);
    expect(n.options.body).toHaveLength(300);
  });

  it("opens the linked page when tapped, or focuses it if it is already open", async () => {
    expect(await tap("/app/me")).toBe(true);
    expect(opened).toEqual(["/app/me"]);

    windows = [{ url: `${ORIGIN}/app/media`, focus: async () => void focused.push("/app/media") }];
    await tap("/app/media");
    expect(focused).toEqual(["/app/media"]);
    expect(opened).toEqual(["/app/me"]);
  });

  it("never opens another site when tapped", async () => {
    await tap("https://evil.example/");
    expect(opened).toEqual(["/app"]);
  });
});
