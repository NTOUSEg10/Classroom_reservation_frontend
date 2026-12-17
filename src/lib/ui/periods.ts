import { minutesOf, type Window } from "./slots";

// NTOU class periods (第 1–11 節), used as quick picks for a window.
const TABLE: [string, string][] = [
  ["08:20", "09:10"],
  ["09:20", "10:10"],
  ["10:20", "11:10"],
  ["11:15", "12:05"],
  ["12:10", "13:00"],
  ["13:10", "14:00"],
  ["14:10", "15:00"],
  ["15:10", "16:00"],
  ["16:05", "16:55"],
  ["17:30", "18:20"],
  ["18:30", "19:20"],
];

export type Period = { number: number; start: number; end: number };

export const PERIODS: Period[] = TABLE.map(([start, end], index) => ({
  number: index + 1,
  start: minutesOf(start),
  end: minutesOf(end),
}));

export type PeriodPick = { window: Window; anchor: number | null };

/**
 * First click picks one period and remembers it as the anchor; a click on a
 * later period extends to the end of that one. An earlier period, or a click
 * after the range is complete, starts over.
 */
export function pickPeriod(anchor: number | null, index: number): PeriodPick {
  const period = PERIODS[index];
  if (anchor === null || index < anchor)
    return { window: { start: period.start, end: period.end }, anchor: index };
  return {
    window: { start: PERIODS[anchor].start, end: period.end },
    anchor: null,
  };
}

/** Periods lying wholly inside a window (to light them up). */
export const periodsIn = (window: Window | null) =>
  window
    ? PERIODS.filter(
        (period) => period.start >= window.start && period.end <= window.end,
      ).map((period) => period.number)
    : [];

/** The periods a window was made from (first to last), if it starts on a
 * period's start and ends on a later period's end; else null. */
export function periodRange(window: Window | null): [number, number] | null {
  if (!window) return null;
  const first = PERIODS.findIndex((period) => period.start === window.start);
  const last = PERIODS.findIndex((period) => period.end === window.end);
  return first >= 0 && last >= first ? [first, last] : null;
}
