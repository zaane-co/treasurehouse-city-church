import { createHmac } from "node:crypto";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { Op } from "./fake-db";

const state = vi.hoisted(() => ({ answer: (() => ({})) as (op: Op) => { data?: unknown; error?: unknown }, fake: null as null | ReturnType<typeof import("./fake-db").fakeDb> }));

vi.mock("@/lib/supabase/admin", async () => {
  const { fakeDb } = await import("./fake-db");
  return {
    createAdminClient: () => {
      state.fake = fakeDb((op) => state.answer(op));
      return state.fake.db;
    },
  };
});

const { fill, frame, sendEmail } = await import("@/lib/email");
const { verifySvix } = await import("@/lib/webhook-signature");
const webhook = await import("@/app/api/resend/webhook/route");

const template = (category: string) => ({
  key: "test.hello",
  category,
  subject: "Hi {{first_name}}",
  html: "<p>Hi {{first_name}}</p>",
  body_text: "Hi {{first_name}}",
  organization_id: null,
});
const ops = () => state.fake!.ops;
const fetchMock = vi.fn();

beforeEach(() => {
  vi.stubGlobal("fetch", fetchMock);
  fetchMock.mockReset();
  vi.stubEnv("RESEND_API_KEY", "re_test");
  vi.stubEnv("RESEND_FROM_EMAIL", "Church <hello@church.test>");
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});

describe("templates", () => {
  it("fills placeholders, escaping them in HTML only", () => {
    expect(fill("Hi {{ name }}, {{missing}}!", { name: "<Ada>" }, true)).toBe("Hi &lt;Ada&gt;, !");
    expect(fill("Hi {{name}}", { name: "<Ada>" }, false)).toBe("Hi <Ada>");
  });
  it("frames the message in the church's layout", () => {
    expect(frame("<p>x</p>")).toContain("Treasurehouse City Church");
  });
});

describe("sending", () => {
  it("sends through Resend and logs the job and the delivery", async () => {
    state.answer = (op) => {
      if (op.table === "message_templates") return { data: [template("updates")] };
      if (op.table === "members") return { data: [{ id: "m1", email_opt_in: true }] };
      if (op.table === "notification_jobs" && op.action === "insert") return { data: { id: "job-1" } };
      return {};
    };
    fetchMock.mockResolvedValue(new Response(JSON.stringify({ id: "re-123" })));

    const result = await sendEmail({ organizationId: "org1", to: " Ada@Church.test ", template: "test.hello", vars: { first_name: "Ada" } });
    expect(result).toEqual({ status: "sent", jobId: "job-1", providerId: "re-123" });

    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe("https://api.resend.com/emails");
    expect(JSON.parse(init.body)).toMatchObject({ to: ["ada@church.test"], subject: "Hi Ada", text: "Hi Ada" });
    const job = ops().find((o) => o.table === "notification_jobs" && o.action === "insert")!.values as Record<string, unknown>;
    expect(job).toMatchObject({ channel: "email", recipient_email: "ada@church.test", recipient_member_id: "m1", status: "processing", body: "Hi Ada" });
    expect(ops().find((o) => o.table === "email_deliveries")!.values).toMatchObject({ notification_job_id: "job-1", provider_message_id: "re-123", status: "sent" });
  });

  it("skips a member who turned email off, and says so in the log", async () => {
    state.answer = (op) => {
      if (op.table === "message_templates") return { data: [template("updates")] };
      if (op.table === "members") return { data: [{ id: "m1", email_opt_in: false }] };
      if (op.table === "notification_jobs") return { data: { id: "job-2" } };
      return {};
    };
    const result = await sendEmail({ organizationId: "org1", to: "ada@church.test", template: "test.hello" });
    expect(result).toEqual({ status: "skipped", jobId: "job-2", reason: "opted-out" });
    expect(fetchMock).not.toHaveBeenCalled();
    expect(ops().find((o) => o.table === "notification_jobs")!.values).toMatchObject({ status: "cancelled" });
  });

  it("always sends security emails and never stores their text", async () => {
    state.answer = (op) => {
      if (op.table === "message_templates") return { data: [{ ...template("security"), body_text: "Code {{code}}" }] };
      if (op.table === "notification_jobs") return { data: { id: "job-3" } };
      return {};
    };
    fetchMock.mockResolvedValue(new Response(JSON.stringify({ id: "re-9" })));
    await sendEmail({ organizationId: "org1", to: "ada@church.test", template: "step_up.code", vars: { code: "123456" } });
    expect(ops().some((o) => o.table === "members")).toBe(false);
    const job = ops().find((o) => o.table === "notification_jobs" && o.action === "insert")!.values as Record<string, unknown>;
    expect(job.body).toBe("(not stored)");
    expect(JSON.stringify(job)).not.toContain("123456");
  });

  it("prefers the church's own template over the default", async () => {
    state.answer = (op) => {
      if (op.table === "message_templates")
        return { data: [template("transactional"), { ...template("transactional"), subject: "Ours", organization_id: "org1" }] };
      if (op.table === "notification_jobs") return { data: { id: "job-4" } };
      return {};
    };
    fetchMock.mockResolvedValue(new Response(JSON.stringify({ id: "re-1" })));
    await sendEmail({ organizationId: "org1", to: "a@b.test", template: "test.hello" });
    expect(JSON.parse(fetchMock.mock.calls[0][1].body).subject).toBe("Ours");
  });

  it("records a failure from Resend", async () => {
    state.answer = (op) => {
      if (op.table === "message_templates") return { data: [template("transactional")] };
      if (op.table === "notification_jobs") return { data: { id: "job-5" } };
      return {};
    };
    fetchMock.mockResolvedValue(new Response(JSON.stringify({ message: "domain not verified" }), { status: 403 }));
    const result = await sendEmail({ organizationId: "org1", to: "a@b.test", template: "test.hello" });
    expect(result).toMatchObject({ status: "failed", reason: "domain not verified" });
    expect(ops().find((o) => o.table === "notification_jobs" && o.action === "update")!.values).toMatchObject({ status: "failed" });
  });

  it("sends nothing without Resend set up", async () => {
    vi.stubEnv("RESEND_API_KEY", "");
    state.answer = (op) => {
      if (op.table === "message_templates") return { data: [template("transactional")] };
      if (op.table === "notification_jobs") return { data: { id: "job-6" } };
      return {};
    };
    vi.spyOn(console, "info").mockImplementation(() => {});
    expect(await sendEmail({ organizationId: "org1", to: "a@b.test", template: "test.hello" })).toMatchObject({ status: "failed" });
    expect(fetchMock).not.toHaveBeenCalled();
  });
});

// A signed request the way Resend (Svix) signs it.
const secretBytes = Buffer.from("test-secret-for-webhooks");
const secret = `whsec_${secretBytes.toString("base64")}`;
function signed(body: string, id = "msg_1", at = Math.floor(Date.now() / 1000)) {
  const sig = createHmac("sha256", secretBytes).update(`${id}.${at}.${body}`).digest("base64");
  return { id, timestamp: String(at), signature: `v1,${sig}` };
}

describe("webhook signature", () => {
  it("accepts a correct signature and refuses tampering, replays and other secrets", () => {
    const body = '{"type":"email.delivered"}';
    const h = signed(body);
    expect(verifySvix(secret, h, body)).toBe(true);
    expect(verifySvix(secret, h, body + " ")).toBe(false);
    expect(verifySvix(`whsec_${Buffer.from("other").toString("base64")}`, h, body)).toBe(false);
    expect(verifySvix(secret, signed(body, "m", Math.floor(Date.now() / 1000) - 600), body)).toBe(false);
    expect(verifySvix(secret, { ...h, signature: null }, body)).toBe(false);
    expect(verifySvix("", h, body)).toBe(false);
  });
});

describe("Resend webhook", () => {
  const post = (event: object, sign = true) => {
    const body = JSON.stringify(event);
    const h = sign ? signed(body) : { id: "x", timestamp: "1", signature: "v1,AAAA" };
    return webhook.POST(
      new Request("http://x/api/resend/webhook", {
        method: "POST",
        body,
        headers: { "svix-id": h.id, "svix-timestamp": h.timestamp, "svix-signature": h.signature },
      })
    );
  };
  beforeEach(() => vi.stubEnv("RESEND_WEBHOOK_SECRET", secret));

  it("refuses unsigned requests", async () => {
    expect((await post({ type: "email.delivered" }, false)).status).toBe(401);
  });

  it("records a delivery", async () => {
    state.answer = (op) =>
      op.table === "email_deliveries" && op.action === "select" && op.filters[0][1] === "provider_message_id"
        ? { data: { id: "d1", recipient_email: "a@b.test", notification_job_id: "job-1", status: "sent" } }
        : {};
    const res = await post({ type: "email.delivered", created_at: "2026-12-26T10:00:00Z", data: { email_id: "re-1" } });
    expect(res.status).toBe(200);
    const update = ops().find((o) => o.table === "email_deliveries" && o.action === "update")!;
    expect(update.values).toMatchObject({ status: "delivered", delivered_at: "2026-12-26T10:00:00Z", provider_event_id: "msg_1" });
  });

  it("turns update emails off for someone who complains", async () => {
    state.answer = (op) => {
      if (op.table === "email_deliveries" && op.filters[0]?.[1] === "provider_message_id")
        return { data: { id: "d1", recipient_email: "a@b.test", notification_job_id: "job-1", status: "delivered" } };
      if (op.table === "notification_jobs") return { data: { organization_id: "org1" } };
      return {};
    };
    await post({ type: "email.complained", data: { email_id: "re-1" } });
    const members = ops().find((o) => o.table === "members")!;
    expect(members.values).toEqual({ email_opt_in: false });
    expect(members.filters).toContainEqual(["eq", "organization_id", "org1"]);
  });

  it("ignores an event it has already seen", async () => {
    state.answer = (op) => (op.table === "email_deliveries" && op.filters[0]?.[1] === "provider_event_id" ? { data: { id: "d1" } } : {});
    expect(await (await post({ type: "email.delivered", data: { email_id: "re-1" } })).json()).toEqual({ duplicate: true });
    expect(ops().some((o) => o.action === "update")).toBe(false);
  });
});
