/** Staff and members sign in on separate pages. This is where each one's pages and links live. */
export type Audience = "staff" | "member";

export const authPaths = {
  staff: { login: "/admin/login", home: "/admin", callback: "/auth/staff/callback", recovery: "/auth/staff/recovery" },
  member: { login: "/login", home: "/app", callback: "/auth/member/callback", recovery: "/auth/member/recovery" },
} as const;

export function isAudience(value: unknown): value is Audience {
  return value === "staff" || value === "member";
}

/** The forgot and reset pages are shared; `?for=staff` sends staff back to their own sign-in. */
export function audienceOf(value: unknown): Audience {
  return value === "staff" ? "staff" : "member";
}

/** Builds a path with query values, leaving out the empty ones. */
export function withQuery(path: string, params: Record<string, string | undefined> = {}) {
  const query = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) if (value) query.set(key, value);
  const text = query.toString();
  return text ? `${path}?${text}` : path;
}

/** `for=staff` on the shared pages, nothing for members. */
export const forParam = (audience: Audience) => (audience === "staff" ? "staff" : undefined);
