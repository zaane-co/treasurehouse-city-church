/**
 * Cloudflare Turnstile, the "are you a person" check on member sign-up (roadmap task 0.11).
 * The browser widget puts a token in the form as `cf-turnstile-response`; the server checks it
 * once with Cloudflare before creating the login.
 *
 * Without TURNSTILE_SECRET_KEY the check passes in development (so sign-up can be tried locally)
 * and fails in production (so sign-up is never open without it).
 * Cloudflare's test keys: site key 1x00000000000000000000AA, secret 1x0000000000000000000000000000000AA.
 */
export const turnstileSiteKey = process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY ?? "";

export async function verifyTurnstile(token: string | null, remoteIp?: string | null): Promise<boolean> {
  const secret = process.env.TURNSTILE_SECRET_KEY;
  if (!secret) return process.env.NODE_ENV !== "production";
  if (!token) return false;

  const body = new URLSearchParams({ secret, response: token });
  if (remoteIp) body.set("remoteip", remoteIp);
  try {
    const res = await fetch("https://challenges.cloudflare.com/turnstile/v0/siteverify", {
      method: "POST",
      body,
      signal: AbortSignal.timeout(8000),
    });
    if (!res.ok) return false;
    const result = (await res.json()) as { success?: boolean };
    return result.success === true;
  } catch {
    return false;
  }
}
