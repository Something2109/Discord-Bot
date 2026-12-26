import type { OptionSpec } from "../command/Command";
import type { Period } from "../web/types";

/** The periods a ranking can cover, with how to name them. */
const PERIODS: Record<Period, string> = { all: "all time", week: "this week", month: "this month" };

/** The option of a command to choose a period, read with readPeriod. */
const periodOption: OptionSpec = {
  name: "period",
  description: "all, week (from Monday) or month, all if empty",
  autocomplete: ({ typed }) =>
    Object.entries(PERIODS)
      .filter(([value, name]) => `${value} ${name}`.includes(typed.toLowerCase()))
      .map(([value, name]) => ({ name, value })),
};

const isPeriod = (value: string): value is Period => Object.keys(PERIODS).includes(value);

/** @returns The period typed, all if empty, undefined if it is not one. */
function readPeriod(typed?: string): Period | undefined {
  const value = typed?.trim().toLowerCase() || "all";
  return isPeriod(value) ? value : undefined;
}

/** The local day, in a form that sorts like the dates. */
function dayKey(date: Date): string {
  const two = (value: number) => String(value).padStart(2, "0");
  return `${date.getFullYear()}-${two(date.getMonth() + 1)}-${two(date.getDate())}`;
}

/** The first day of the week, a Monday, or of the month. */
function startOf(period: Exclude<Period, "all">, now: Date): Date {
  const [year, month, day] = [now.getFullYear(), now.getMonth(), now.getDate()];
  if (period === "month") return new Date(year, month, 1);
  // getDay counts from Sunday
  return new Date(year, month, day - ((now.getDay() + 6) % 7));
}

/** The day a period starts, as the counts are saved by day. */
const periodStart = (period: Exclude<Period, "all">, now: Date) => dayKey(startOf(period, now));

export { PERIODS, dayKey, periodOption, periodStart, readPeriod, startOf };
