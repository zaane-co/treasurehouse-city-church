"use server";

import { cookies } from "next/headers";
import { revalidatePath } from "next/cache";
import { parseTextSize, parseTheme, PREF_MAX_AGE, STREAK_COOKIE, TEXT_COOKIE, THEME_COOKIE } from "@/lib/member-prefs";

const options = { path: "/", maxAge: PREF_MAX_AGE, sameSite: "lax" as const, httpOnly: true, secure: process.env.NODE_ENV === "production" };

export async function setTheme(form: FormData) {
  (await cookies()).set(THEME_COOKIE, parseTheme(form.get("theme")), options);
  revalidatePath("/app", "layout");
}

export async function setShowStreak(form: FormData) {
  (await cookies()).set(STREAK_COOKIE, form.get("show") === "off" ? "off" : "on", options);
  revalidatePath("/app", "layout");
}

export async function setTextSize(form: FormData) {
  (await cookies()).set(TEXT_COOKIE, parseTextSize(form.get("size")), options);
  revalidatePath("/app", "layout");
}
