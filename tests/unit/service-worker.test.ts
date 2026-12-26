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
let boxes: Map<string, Map<string, { status: number; body: string }>>;
/** What the pretend site answers: a page's text, or null for a missing file. */
let site: Record<string, string | null>;

function load() {
  listeners = {};
  stored = [];
  shown = [];
  opened = [];
  focused = [];
  windows = [];
  boxes = new Map();
  site = {};
  type Req = string | { url: string };
  const key = (req: Req) => {
    const url = new URL(typeof req === "string" ? req : req.url, ORIGIN);
    return url.pathname + url.search;
  };
  const open = (name: string) => {
    const box = boxes.get(name) ?? new Map<string, { status: number; body: string }>();
    boxes.set(name, box);
    return {
      match: async (req: Req) => box.get(key(req)),
      put: async (req: Req, res: { status: number; body: string }) => {
        box.set(key(req), res);
        stored.push(key(req));
      },
      keys: async () => [...box.keys()].map((k) => ({ url: ORIGIN + k })),
      delete: async (req: Req) => box.delete(key(req)),
    };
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
    caches: {
      open: async (name: string) => open(name),
      match: async (req: Req) => [...boxes.values()].map((b) => b.get(key(req))).find(Boolean),
      keys: async () => [...boxes.keys()],
      delete: async (name: string) => boxes.delete(name),
    },
    fetch: async (req: Req) => {
      if (network === "down") throw new TypeError("offline");
      const body = site[key(req)];
      return { ok: body !== null, status: body === null ? 404 : 200, type: "basic", body: body ?? "", text: async () => body ?? "", clone() { return this; } };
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

/** Sends the worker an install, activate or message event and waits for its work. */
async function run(type: "install" | "activate" | "message", data?: unknown) {
  let done: Promise<unknown> = Promise.resolve();
  listeners[type]({ data, waitUntil: (p: Promise<unknown>) => (done = p) });
  await done;
}

describe("the offline page", () => {
  const page = (build: string) =>
    `<link href="/_next/static/${build}.css"><script src="/_next/static/${build}.js?dpl=x"></script><script>push("[\\"/_next/static/${build}-part.js\\"]")</script>`;
  const inBox = () => [...(boxes.get("thcc-offline-v2")?.keys() ?? [])].sort();

  it("is saved with every file it names, and opens in place of any app screen", async () => {
    site["/offline"] = page("a");
    await run("install");
    expect(inBox()).toEqual(["/_next/static/a-part.js", "/_next/static/a.css", "/_next/static/a.js?dpl=x", "/icons/icon-192.png", "/offline"]);
    network = "down";
    const { response } = await send("/app/devotional/2026-12-26", { mode: "navigate" });
    expect((response as { body: string }).body).toBe(page("a"));
    expect((await send("/_next/static/a.js?dpl=x")).response).toMatchObject({ status: 200 });
  });

  it("moves to a new version, dropping the old one's files", async () => {
    site["/offline"] = page("a");
    await run("install");
    site["/offline"] = page("b");
    await run("message", { type: "keep-offline-page" });
    expect(inBox().join()).not.toContain("/a");
    expect(inBox()).toContain("/_next/static/b.css");
  });

  it("keeps the working copy when the new one is incomplete or there's no connection", async () => {
    site["/offline"] = page("a");
    await run("install");
    site["/offline"] = page("b");
    site["/_next/static/b.css"] = null;
    await run("message", { type: "keep-offline-page" });
    expect(boxes.get("thcc-offline-v2")!.get("/offline")!.body).toBe(page("a"));
    network = "down";
    await run("message", { type: "keep-offline-page" });
    expect(boxes.get("thcc-offline-v2")!.get("/offline")!.body).toBe(page("a"));
  });

  it("survives an update of the worker, which clears older versions only", async () => {
    site["/offline"] = page("a");
    boxes.set("thcc-shell-v1", new Map());
    await run("install");
    await run("activate");
    expect([...boxes.keys()]).toEqual(["thcc-offline-v2"]);
  });

  it("goes with everything else on sign-out", async () => {
    site["/offline"] = page("a");
    await run("install");
    await run("message", { type: "clear-caches" });
    expect(boxes.size).toBe(0);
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
