import { describe, expect, it } from "vitest";
import { parseTextSize, parseTheme, textSizePx, textSizes } from "@/lib/member-prefs";

describe("member display settings", () => {
  it("reads known themes and falls back to the phone's setting", () => {
    expect(parseTheme("dark")).toBe("dark");
    expect(parseTheme("light")).toBe("light");
    expect(parseTheme(undefined)).toBe("system");
    expect(parseTheme("purple")).toBe("system");
  });

  it("reads known text sizes and falls back to default", () => {
    expect(parseTextSize("xl")).toBe("xl");
    expect(parseTextSize("")).toBe("md");
    expect(parseTextSize("huge")).toBe("md");
  });

  it("text sizes only ever grow from small to extra large", () => {
    const px = textSizes.map((s) => textSizePx[s]);
    expect([...px].sort((a, b) => a - b)).toEqual(px);
    expect(textSizePx.md).toBe(16);
  });
});
