import { describe, expect, it } from "vitest";
import { isRead, withRead } from "@/lib/announcements-read";

const ADA = "a1111111-0000-4000-8000-000000000001";
const BEN = "b2222222-0000-4000-8000-000000000002";
const news = (n: number) => `${String(n).padStart(8, "0")}-0000-4000-8000-000000000000`;

describe("announcements put away on Home", () => {
  it("remembers each one, and only that one", () => {
    const cookie = withRead(withRead(undefined, ADA, news(1)), ADA, news(2));
    expect([1, 2, 3].map((n) => isRead(cookie, ADA, news(n)))).toEqual([true, true, false]);
    expect(isRead(undefined, ADA, news(1))).toBe(false);
  });

  it("doesn't hide them from the next person on a shared phone", () => {
    const cookie = withRead(undefined, ADA, news(1));
    expect(isRead(cookie, BEN, news(1))).toBe(false);
    expect(isRead(withRead(cookie, BEN, news(2)), BEN, news(1))).toBe(false);
  });

  it("stays small: the last 40, each once, in characters a cookie allows", () => {
    let cookie = "";
    for (let n = 1; n <= 60; n++) cookie = withRead(withRead(cookie, ADA, news(n)), ADA, news(n));
    expect(cookie.split(".")).toHaveLength(41);
    expect(isRead(cookie, ADA, news(60))).toBe(true);
    expect(isRead(cookie, ADA, news(20))).toBe(false);
    expect(cookie).toMatch(/^[0-9a-f.]+$/);
  });
});
