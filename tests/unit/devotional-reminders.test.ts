import { beforeEach, describe, expect, it, vi } from "vitest";
import { handlers, toB64url, type Db, type Job, type Vapid } from "../../supabase/functions/jobs-worker/worker";
import { DEFAULT_REMINDER_TIME, isReminderTime, reminderTimeLabel, reminderTimes } from "@/lib/reminder-times";
import { fakeDb } from "./fake-db";

const state = vi.hoisted(() => ({ db: null as unknown }));
vi.mock("@/lib/supabase/server", () => ({ createClient: async () => state.db }));
const { setDevotionalReminderTime } = await import("@/lib/reminder-actions");
const { devotionalReminderTime } = await import("@/lib/reminders");

describe("reminder times", () => {
  it("run every half hour from 4 am to 10 pm", () => {
    expect(reminderTimes).toHaveLength(37);
    expect([reminderTimes[0], reminderTimes[1], reminderTimes[36]]).toEqual(["04:00", "04:30", "22:00"]);
    expect(isReminderTime(DEFAULT_REMINDER_TIME)).toBe(true);
    expect(isReminderTime("06:15")).toBe(false);
  });

  it("read as people say them", () => {
    expect(["06:00", "12:30", "22:00"].map(reminderTimeLabel)).toEqual(["6:00 am", "12:30 pm", "10:00 pm"]);
  });
});

describe("a member's own time", () => {
  let ops: ReturnType<typeof fakeDb>["ops"];
  const use = (answer?: Parameters<typeof fakeDb>[0]) => {
    const fake = fakeDb(answer);
    state.db = fake.db;
    ops = fake.ops;
  };
  beforeEach(() => use());

  it("is saved through the database function", async () => {
    expect(await setDevotionalReminderTime("05:30")).toEqual({ ok: true });
    expect(ops[0]).toMatchObject({ table: "rpc:set_devotional_reminder_time", values: { p_time: "05:30" } });
  });

  it("must be one from the list", async () => {
    expect((await setDevotionalReminderTime("03:00")).ok).toBe(false);
    expect(ops).toHaveLength(0);
  });

  it("says when it could not be saved", async () => {
    use(() => ({ error: { message: "down" } }));
    expect(await setDevotionalReminderTime("05:30")).toEqual({ ok: false, error: "Could not save that time." });
  });

  it("is 6 am until they choose one", async () => {
    expect(await devotionalReminderTime()).toBe("06:00");
    use(() => ({ data: { remind_at: "19:30:00" } }));
    expect(await devotionalReminderTime()).toBe("19:30");
  });
});

describe("sending reminders", () => {
  const job: Job = { id: "j1", organization_id: "o1", kind: "devotional.remind", payload: { devotional_id: "d1" }, attempts: 1, max_attempts: 5 };
  const raw = async (key: CryptoKey) => toB64url(new Uint8Array(await crypto.subtle.exportKey("raw", key)));

  async function set(up: { skip?: string; codes?: Record<string, number>; results?: Record<string, string> }) {
    const signing = (await crypto.subtle.generateKey({ name: "ECDSA", namedCurve: "P-256" }, true, ["sign", "verify"])) as CryptoKeyPair;
    const phone = (await crypto.subtle.generateKey({ name: "ECDH", namedCurve: "P-256" }, true, ["deriveBits"])) as CryptoKeyPair;
    const vapid: Vapid = { publicKey: await raw(signing.publicKey), privateKey: (await crypto.subtle.exportKey("jwk", signing.privateKey)).d!, subject: "https://church.test" };
    const p256dh = await raw(phone.publicKey);
    const device = (id: string) => ({ subscription_id: id, endpoint: `https://fcm.googleapis.com/fcm/send/${id}`, p256dh, auth: toB64url(new Uint8Array(16)) });
    const recorded: Record<string, unknown>[] = [];
    const db: Db = {
      rpc: async <T,>(fn: string, args?: Record<string, unknown>) => {
        if (fn === "prepare_devotional_pushes") {
          expect(args).toEqual({ p_job_id: "j1" });
          const prep = up.skip ? { skip: up.skip } : { title: "Today's devotional", body: "Strength", url: "/app/devotional/2030-01-05", tag: "devotional", pushes: [device("a"), device("b")] };
          return { data: prep as T, error: null };
        }
        recorded.push(args!);
        return { data: (up.results?.[args!.p_subscription_id as string] ?? "sent") as T, error: null };
      },
    };
    const send = vi.fn(async (url: RequestInfo | URL) => new Response(null, { status: up.codes?.[String(url).split("/").pop()!] ?? 201 }));
    return { ctx: { db, vapid, fetch: send as unknown as typeof fetch }, recorded, send };
  }

  it("pushes to each phone and saves each result", async () => {
    const { ctx, recorded, send } = await set({});
    expect(await handlers["devotional.remind"](job, ctx)).toEqual({ devices: 2, sent: 2 });
    expect(send).toHaveBeenCalledTimes(2);
    expect(recorded).toContainEqual({ p_job_id: "j1", p_subscription_id: "a", p_status_code: 201 });
  });

  it("tries the job again when a push service was busy", async () => {
    const { ctx, recorded } = await set({ codes: { b: 503 }, results: { b: "pending" } });
    await expect(handlers["devotional.remind"](job, ctx)).rejects.toThrow(/tried again/);
    expect(recorded).toHaveLength(2);
  });

  it("sends nothing for a devotional that was taken down", async () => {
    const { ctx, send } = await set({ skip: "not approved any more" });
    expect(await handlers["devotional.remind"](job, ctx)).toEqual({ skipped: "not approved any more" });
    expect(send).not.toHaveBeenCalled();
  });
});
