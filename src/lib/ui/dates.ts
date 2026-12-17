import { addDays, dateInput, taipeiISO } from "#lib/time.ts";

// Calendar helpers on "YYYY-MM-DD" strings, always in Asia/Taipei.
const WEEKDAYS = ["週日", "週一", "週二", "週三", "週四", "週五", "週六"];

const noon = (date: string) => new Date(`${date}T12:00:00+08:00`);

export const weekdayLabel = (date: string) => WEEKDAYS[noon(date).getUTCDay()];

/** "12/16 週三" */
export const shortDate = (date: string) =>
  `${Number(date.slice(5, 7))}/${Number(date.slice(8, 10))} ${weekdayLabel(date)}`;

/** Consecutive days for the date strip. */
export const stripDays = (from: string, count = 7) =>
  Array.from({ length: count }, (_, index) => {
    const value = addDays(from, index);
    return {
      value,
      weekday: weekdayLabel(value),
      day: String(Number(value.slice(8))),
    };
  });

/** Monday-first weeks of a month; days outside the month are null. */
export function monthGrid(year: number, month: number) {
  const first = `${year}-${String(month).padStart(2, "0")}-01`;
  const lead = (noon(first).getUTCDay() + 6) % 7;
  const length = new Date(Date.UTC(year, month, 0)).getUTCDate();
  const cells: (string | null)[] = Array.from({ length: lead }, () => null);
  for (let day = 0; day < length; day++) cells.push(addDays(first, day));
  while (cells.length % 7) cells.push(null);
  const weeks: (string | null)[][] = [];
  for (let i = 0; i < cells.length; i += 7) weeks.push(cells.slice(i, i + 7));
  return weeks;
}

export const shiftMonth = (year: number, month: number, delta: number) => {
  const index = year * 12 + (month - 1) + delta;
  return { year: Math.floor(index / 12), month: (index % 12) + 1 };
};

/** Minutes after midnight of `date` for an ISO instant, clamped to that day. */
export const minutesInDay = (iso: string, date: string) => {
  const start = new Date(taipeiISO(date, "00:00")).getTime();
  const minutes = (new Date(iso).getTime() - start) / 60_000;
  return Math.max(0, Math.min(1440, minutes));
};

/** Current minutes after midnight in Taipei. */
export const nowMinutes = (now = new Date()) =>
  minutesInDay(now.toISOString(), dateInput(now));
