import { describe, expect, it } from "vitest";
import { pickVoice } from "@/lib/pick-voice";

const voice = (name: string, lang: string, localService = true) => ({ name, lang, localService });
// As listed by Chrome and Edge on Windows, in their own order (checked 2026-12-26).
const chrome = [
  voice("Microsoft George - English (United Kingdom)", "en-GB"),
  voice("Microsoft Hazel - English (United Kingdom)", "en-GB"),
  voice("Google US English", "en-US", false),
  voice("Google UK English Female", "en-GB", false),
];
const edge = [
  voice("Microsoft George - English (United Kingdom)", "en-GB"),
  voice("Microsoft Sonia Online (Natural) - English (United Kingdom)", "en-GB", false),
  voice("Microsoft Ezinne Online (Natural) - English (Nigeria)", "en-NG", false),
  voice("Microsoft Abeo Online (Natural) - English (Nigeria)", "en-NG", false),
  voice("Microsoft Aria Online (Natural) - English (United States)", "en-US", false),
];

describe("pickVoice", () => {
  it("passes over the robotic voices Windows lists first", () => {
    expect(pickVoice(chrome, true)?.name).toBe("Google UK English Female");
    expect(pickVoice(edge, true)?.name).toMatch(/Abeo/);
  });

  it("uses a voice on the device when there is no internet", () => {
    expect(pickVoice(chrome, false)?.name).toMatch(/George/);
  });

  it("prefers Nigerian, then British, among voices of the same kind", () => {
    const android = [voice("English United States", "en_US"), voice("English United Kingdom", "en_GB"), voice("English Nigeria", "en_NG")];
    expect(pickVoice(android, true)?.lang).toBe("en_NG");
    expect(pickVoice(android.slice(0, 2), true)?.lang).toBe("en_GB");
  });

  it("avoids the novelty voices on Apple devices", () => {
    const apple = [voice("Eddy (English (UK))", "en-GB"), voice("Daniel", "en-GB"), voice("Samantha", "en-US")];
    expect(pickVoice(apple, true)?.name).toBe("Daniel");
    expect(pickVoice([...apple, voice("Samantha (Enhanced)", "en-US")], true)?.name).toBe("Samantha (Enhanced)");
  });

  it("gives nothing when there is no English voice", () => {
    expect(pickVoice([voice("Amélie", "fr-CA")], true)).toBeUndefined();
    expect(pickVoice([], true)).toBeUndefined();
  });
});
