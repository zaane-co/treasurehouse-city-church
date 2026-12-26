import { describe, expect, it } from "vitest";
import { browserFrom, promptState, unblockSteps } from "@/lib/notify-prompt";

describe("promptState", () => {
  const base = { support: "ready" as const, subscribed: false, snoozed: false };

  it("offers Turn on where push works and isn't on", () => {
    expect(promptState(base)).toBe("ask");
  });

  it("hides once this phone is signed up, or while still checking", () => {
    expect(promptState({ ...base, subscribed: true })).toBe("hidden");
    expect(promptState({ ...base, subscribed: null })).toBe("hidden");
  });

  it("asks iPhone users to add the app to the home screen first", () => {
    expect(promptState({ ...base, support: "needs-install", subscribed: null })).toBe("install-first");
  });

  it("explains how to unblock when notifications were refused", () => {
    expect(promptState({ ...base, support: "blocked" })).toBe("blocked");
  });

  it("stays away when put off, or where push can't work", () => {
    expect(promptState({ ...base, snoozed: true })).toBe("hidden");
    expect(promptState({ ...base, support: "needs-install", snoozed: true })).toBe("hidden");
    expect(promptState({ ...base, support: "unsupported" })).toBe("hidden");
    expect(promptState({ ...base, support: "loading" })).toBe("hidden");
  });
});

describe("browserFrom", () => {
  const cases: [string, number, string][] = [
    ["Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Mobile Safari/537.36", 5, "chrome-android"],
    ["Mozilla/5.0 (Linux; Android 13; SM-A536B) AppleWebKit/537.36 (KHTML, like Gecko) SamsungBrowser/26.0 Chrome/122.0 Mobile Safari/537.36", 5, "samsung"],
    ["Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36", 0, "chrome"],
    ["Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36 Edg/131.0", 0, "edge"],
    ["Mozilla/5.0 (Windows NT 10.0; Win64; x64; rv:133.0) Gecko/20100101 Firefox/133.0", 0, "firefox"],
    ["Mozilla/5.0 (Macintosh; Intel Mac OS X 14_6) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Safari/605.1.15", 0, "safari-mac"],
    ["Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Mobile/15E148 Safari/604.1", 5, "safari-ios"],
    ["Mozilla/5.0 (Macintosh; Intel Mac OS X 14_6) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Safari/605.1.15", 5, "safari-ios"],
  ];
  it.each(cases)("reads %s", (ua, touch, expected) => {
    expect(browserFrom(ua, touch)).toBe(expected);
  });
});

it("gives three steps for every browser", () => {
  for (const b of ["chrome-android", "samsung", "chrome", "edge", "firefox", "safari-mac", "safari-ios", "other"] as const) {
    expect(unblockSteps(b)).toHaveLength(3);
  }
});
