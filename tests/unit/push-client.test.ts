import { describe, expect, it } from "vitest";
import { base64UrlToBytes, pushSupport } from "@/lib/push-client";

describe("pushSupport", () => {
  const base = { hasPush: true, ios: false, standalone: false, permission: "default" as const };

  it("is ready on a browser that has push", () => {
    expect(pushSupport(base)).toBe("ready");
    expect(pushSupport({ ...base, permission: "granted" })).toBe("ready");
  });

  it("asks iPhone users to add the app to the home screen first", () => {
    expect(pushSupport({ ...base, ios: true, hasPush: false })).toBe("needs-install");
    expect(pushSupport({ ...base, ios: true, standalone: true })).toBe("ready");
  });

  it("says so when the browser has no push or the person blocked it", () => {
    expect(pushSupport({ ...base, hasPush: false })).toBe("unsupported");
    expect(pushSupport({ ...base, permission: "unavailable" })).toBe("unsupported");
    expect(pushSupport({ ...base, permission: "denied" })).toBe("blocked");
  });
});

describe("base64UrlToBytes", () => {
  it("decodes base64url without padding", () => {
    expect(Array.from(base64UrlToBytes("AQID_-8"))).toEqual([1, 2, 3, 255, 239]);
  });

  it("gives a 65-byte key for a VAPID public key", () => {
    const key = "BEl62iUYgUivxIkv69yViEuiBIa-Ib9-SkvMeAtA3LFgDzkrxZJjSgSnfckjBJuBkr3qBUYIHBQFLXYp5Nksh8U";
    expect(base64UrlToBytes(key)).toHaveLength(65);
  });
});
