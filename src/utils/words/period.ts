import type { Period } from "../web/types";

/** The periods a ranking can cover, with how to name them. */
const PERIODS: Record<Period, string> = { all: "all time", week: "this week", month: "this month" };

/** The local day, in a form that sorts like the dates. */
function dayKey(date: Date): string {
  const two = (value: number) => String(value).padStart(2, "0");
  return `${date.getFullYear()}-${two(date.getMonth() + 1)}-${two(date.getDate())}`;
}

/** The first day of the week, a Monday, or of the month. */
function periodStart(period: Exclude<Period, "all">, now: Date): string {
  const [year, month, day] = [now.getFullYear(), now.getMonth(), now.getDate()];
  if (period === "month") return dayKey(new Date(year, month, 1));
  // getDay counts from Sunday
  return dayKey(new Date(year, month, day - ((now.getDay() + 6) % 7)));
}

export { PERIODS, dayKey, periodStart };
