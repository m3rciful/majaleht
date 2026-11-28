// Dates of a building: "today" is the local date in Estonia, also on a
// server in another time zone. Calendar dates are "YYYY-MM-DD" strings.

/** Time zone of the buildings (Estonia); see src/i18n/request.ts. */
const BUILDING_TIME_ZONE = "Europe/Tallinn";

/** Today's date ("YYYY-MM-DD") in the building's time zone. */
export function buildingToday(now = new Date()): string {
  // en-CA formats dates as YYYY-MM-DD
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: BUILDING_TIME_ZONE,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(now);
}

/** A "YYYY-MM-DD" string that is a real calendar date (not 2026-02-30). */
export function isRealDate(s: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(s)) return false;
  const d = new Date(`${s}T00:00:00Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().startsWith(s);
}
