/**
 * Which announcements someone has put away on Home (roadmap 1.11). Kept in a cookie, so the server
 * leaves them out of the first paint. It starts with the login it belongs to: on a shared phone, one
 * person's "Got it" doesn't hide church news from the next. The first 8 characters of an id are
 * enough to tell a church's recent announcements apart.
 */
export const READ_COOKIE = "member_news_read";
const KEEP = 40;

const short = (id: string) => id.slice(0, 8);

function readIds(cookie: string | undefined, userId: string): string[] {
  const [owner, ...ids] = (cookie ?? "").split(".");
  return owner === short(userId) ? ids : [];
}

export const isRead = (cookie: string | undefined, userId: string, id: string) => readIds(cookie, userId).includes(short(id));

/** The cookie's new value once `id` is put away. The oldest ones drop off after 40. */
export function withRead(cookie: string | undefined, userId: string, id: string): string {
  const others = readIds(cookie, userId).filter((x) => x !== short(id));
  return [short(userId), ...[...others, short(id)].slice(-KEEP)].join(".");
}
