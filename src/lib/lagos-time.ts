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

/**
 * The other way: a stored UTC time as a datetime-local value in Lagos time,
 * for an edit form's default. Empty for no time or one that is not valid.
 */
export function isoToLagosLocal(iso: string | null | undefined): string {
  if (!iso) return "";
  const t = new Date(iso).getTime();
  if (Number.isNaN(t)) return "";
  return new Date(t + 60 * 60 * 1000).toISOString().slice(0, 16);
}
