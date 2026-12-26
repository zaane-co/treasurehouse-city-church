/**
 * Display settings for the member app (roadmap 0.22). Kept in cookies so the server renders the
 * right theme and text size on the first paint, with no flash. They apply only inside /app.
 */
export const THEME_COOKIE = "member_theme";
export const TEXT_COOKIE = "member_text";
export const STREAK_COOKIE = "member_streak";

export const themes = ["system", "light", "dark"] as const;
export type Theme = (typeof themes)[number];
export const themeLabels: Record<Theme, string> = { system: "Same as phone", light: "Light", dark: "Dark" };

export const textSizes = ["sm", "md", "lg", "xl"] as const;
export type TextSize = (typeof textSizes)[number];
export const textSizeLabels: Record<TextSize, string> = { sm: "Small", md: "Default", lg: "Large", xl: "Extra large" };
/** Root font size for each setting. Every rem-based size in the app scales with it. */
export const textSizePx: Record<TextSize, number> = { sm: 15, md: 16, lg: 18, xl: 20 };

export function parseTheme(value: unknown): Theme {
  return themes.includes(value as Theme) ? (value as Theme) : "system";
}

export function parseTextSize(value: unknown): TextSize {
  return textSizes.includes(value as TextSize) ? (value as TextSize) : "md";
}

/** The reading streak shows unless the member hid it. */
export const parseShowStreak = (value: unknown) => value !== "off";

/** A year; the setting is renewed whenever the member changes it. */
export const PREF_MAX_AGE = 60 * 60 * 24 * 365;
