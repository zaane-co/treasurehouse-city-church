import { afterEach, describe, expect, it, vi } from "vitest";
import { track } from "@/lib/track";

afterEach(() => vi.unstubAllGlobals());

describe("usage events from the app", () => {
  it("go out as a beacon the events route can read", () => {
    const sendBeacon = vi.fn((url: string, body: string) => Boolean(url && body));
    vi.stubGlobal("navigator", { sendBeacon });
    track("devotional.opened", { devotional_id: "d1" });
    const [url, body] = sendBeacon.mock.calls[0];
    expect(url).toBe("/api/events");
    const sent = JSON.parse(body);
    expect(sent).toMatchObject({ source: "app", events: [{ event: "devotional.opened", props: { devotional_id: "d1" } }] });
    expect(sent.events[0].at).toMatch(/^\d{4}-\d\d-\d\dT/);
  });

  it("fall back to fetch when the browser refuses the beacon", () => {
    const send = vi.fn(async () => new Response(null, { status: 204 }));
    vi.stubGlobal("navigator", { sendBeacon: () => false });
    vi.stubGlobal("fetch", send);
    track("devotional.opened");
    expect(send).toHaveBeenCalledWith("/api/events", expect.objectContaining({ method: "POST", keepalive: true }));
  });

  it("never break the page", () => {
    vi.stubGlobal("navigator", { sendBeacon: () => { throw new Error("blocked"); } });
    expect(() => track("devotional.opened")).not.toThrow();
  });
});
