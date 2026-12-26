import { cookies } from "next/headers";
import { parseShowStreak, parseTextSize, parseTheme, STREAK_COOKIE, TEXT_COOKIE, THEME_COOKIE, type TextSize, type Theme } from "@/lib/member-prefs";

/** The member's display settings, read from cookies on the server. */
export async function readPreferences(): Promise<{ theme: Theme; textSize: TextSize; showStreak: boolean }> {
  const jar = await cookies();
  return {
    theme: parseTheme(jar.get(THEME_COOKIE)?.value),
    textSize: parseTextSize(jar.get(TEXT_COOKIE)?.value),
    showStreak: parseShowStreak(jar.get(STREAK_COOKIE)?.value),
  };
}
