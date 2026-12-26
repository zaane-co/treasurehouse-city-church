/**
 * Whether a request that changes something came from our own pages. Browsers send Origin on
 * POST and DELETE, so another site can't use a signed-in person's cookies to upload or delete.
 */
export function sameOrigin(request: Request) {
  const origin = request.headers.get("origin");
  const site = request.headers.get("sec-fetch-site");
  if (site && site !== "same-origin") return false;
  if (!origin) return site === "same-origin";
  const host = request.headers.get("x-forwarded-host") ?? request.headers.get("host");
  try {
    return new URL(origin).host === host;
  } catch {
    return false;
  }
}
