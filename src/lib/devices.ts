import { after } from "next/server";
import { headers } from "next/headers";
import { createClient as createPlainClient, type SupabaseClient } from "@supabase/supabase-js";

/** "Chrome on Android", "Safari on iPhone": enough for someone to recognise their own device. */
export function deviceLabel(userAgent: string | null | undefined) {
  const ua = userAgent ?? "";
  const os = /iPhone/.test(ua)
    ? "iPhone"
    : /iPad/.test(ua)
      ? "iPad"
      : /Android/.test(ua)
        ? "Android"
        : /Windows/.test(ua)
          ? "Windows"
          : /Mac OS X|Macintosh/.test(ua)
            ? "Mac"
            : /Linux/.test(ua)
              ? "Linux"
              : "";
  const browser = /Edg\//.test(ua)
    ? "Edge"
    : /SamsungBrowser/.test(ua)
      ? "Samsung Internet"
      : /OPR\/|Opera/.test(ua)
        ? "Opera"
        : /Firefox\/|FxiOS/.test(ua)
          ? "Firefox"
          : /Chrome\/|CriOS/.test(ua)
            ? "Chrome"
            : /Safari\//.test(ua)
              ? "Safari"
              : "";
  if (browser && os) return `${browser} on ${os}`;
  return browser || os || "Unknown device";
}

/**
 * Records the browser this request came from in `devices` (roadmap 0.13, P18), after the page has
 * been sent so it never slows it down. The database writes at most once every 15 minutes per
 * session. The access token is read now, because cookies can't be read once the response is gone.
 */
export async function recordDevice(supabase: SupabaseClient) {
  const [{ data }, h] = await Promise.all([supabase.auth.getSession(), headers()]);
  const token = data.session?.access_token;
  if (!token) return;
  const userAgent = h.get("user-agent");
  after(async () => {
    const db = createPlainClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!, {
      global: { headers: { Authorization: `Bearer ${token}` } },
      auth: { persistSession: false, autoRefreshToken: false },
    });
    await db.rpc("touch_device", { p_label: deviceLabel(userAgent), p_user_agent: userAgent?.slice(0, 300) ?? null });
  });
}
