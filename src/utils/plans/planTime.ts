const TIME = /^(?:(\d{1,2})\/(\d{1,2})\s+)?(\d{1,2})(?::(\d{2})|h(\d{2})?)$/i;
/** How far a plan can be, in days. */
const MAX_DAYS = 30;
const DAY = 24 * 60 * 60 * 1000;

/**
 * Read when to play, in the time zone of the computer: "20:00", "20h30", or "28/12 20:00".
 * An hour already past today is the one of tomorrow.
 * @returns The time, or why it is not one.
 */
export function readPlanTime(text: string, now = new Date()): Date | string {
  const match = TIME.exec(text.trim());
  const [day, month, hour, minute] = match
    ? [match[1], match[2], match[3], match[4] ?? match[5] ?? 0].map(Number)
    : [];
  if (!match || hour > 23 || minute > 59) return "Give a time like 20:00, 20h30 or 28/12 20:00";

  if (!match[1]) {
    const at = (days: number) =>
      new Date(now.getFullYear(), now.getMonth(), now.getDate() + days, hour, minute);
    return at(0) > now ? at(0) : at(1);
  }

  const on = (year: number) => new Date(year, month - 1, day, hour, minute);
  const time = on(now.getFullYear()) > now ? on(now.getFullYear()) : on(now.getFullYear() + 1);
  // The 31/02 would be read as a day of March
  if (time.getDate() !== day || time.getMonth() !== month - 1) return `There is no day ${day}/${month}`;
  if (time.getTime() - now.getTime() > MAX_DAYS * DAY) return `Choose a time to come, in the next ${MAX_DAYS} days`;
  return time;
}
