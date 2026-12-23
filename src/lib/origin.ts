import { headers } from "next/headers";

/**
 * The address the visitor is using (http://localhost:3012 locally, the live domain once deployed).
 * Google and reset-email links send people back here. Supabase only follows addresses listed
 * under Authentication > URL Configuration > Redirect URLs, so a forged Host header goes nowhere.
 */
export async function requestOrigin() {
  const h = await headers();
  const host = h.get("x-forwarded-host") ?? h.get("host") ?? "localhost:3012";
  const local = host.startsWith("localhost") || host.startsWith("127.0.0.1");
  const proto = h.get("x-forwarded-proto")?.split(",")[0].trim() ?? (local ? "http" : "https");
  return `${proto}://${host}`;
}
