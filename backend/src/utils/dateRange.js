const DAY_MS = 24 * 60 * 60 * 1000;
const BUSINESS_TIME_ZONE = "Asia/Kolkata";

/**
 * Task due dates are stored as a bare date (UTC midnight of "YYYY-MM-DD").
 * "Today" must therefore be the business-timezone calendar date, expressed as
 * the same UTC-midnight instant, so `dueDate >= start && dueDate < end` means
 * "due today" regardless of the server's own timezone.
 */
export function getTodayBounds(now = new Date()) {
  const ymd = new Intl.DateTimeFormat("en-CA", {
    timeZone: BUSINESS_TIME_ZONE,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(now);

  const start = new Date(`${ymd}T00:00:00.000Z`);

  return { date: ymd, start, end: new Date(start.getTime() + DAY_MS) };
}
