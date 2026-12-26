/**
 * Staff type dates and times in Lagos time. Lagos is UTC+1 all year, with no
 * daylight saving, so a fixed offset is exact. Parsing a datetime-local value
 * without it would use the server's own time zone, which is usually UTC.
 */
export const LAGOS_OFFSET = "+01:00";

/**
 * Turns a datetime-local value ("2026-12-27T09:30", seconds optional) typed in
 * Lagos time into an ISO string in UTC.
 * Returns null for an empty value and undefined for one that is not a valid time.
 */
export function lagosLocalToIso(value: string | null | undefined): string | null | undefined {
  if (!value) return null;
  const match = /^(\d{4}-\d{2}-\d{2}T\d{2}:\d{2})(:\d{2})?$/.exec(value.trim());
  if (!match) return undefined;
  const date = new Date(`${match[1]}${match[2] ?? ":00"}${LAGOS_OFFSET}`);
  return Number.isNaN(date.getTime()) ? undefined : date.toISOString();
}
