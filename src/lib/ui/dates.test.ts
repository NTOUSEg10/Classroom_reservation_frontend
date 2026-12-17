import { describe, expect, it } from "vitest";
import {
  minutesInDay,
  monthGrid,
  shiftMonth,
  shortDate,
  stripDays,
  weekdayLabel,
} from "./dates";

describe("dates", () => {
  it("labels weekdays in Taipei", () => {
    expect(weekdayLabel("2026-12-16")).toBe("週三");
    expect(shortDate("2026-12-16")).toBe("12/16 週三");
  });
  it("builds a seven-day strip across a month end", () => {
    const days = stripDays("2026-12-29");
    expect(days.map((day) => day.value)).toEqual([
      "2026-12-29",
      "2026-12-30",
      "2026-12-31",
      "2027-01-01",
      "2027-01-02",
      "2027-01-03",
      "2027-01-04",
    ]);
    expect(days[3]).toEqual({ value: "2027-01-01", weekday: "週五", day: "1" });
  });
  it("lays out a Monday-first month", () => {
    const weeks = monthGrid(2026, 12);
    expect(weeks[0]).toEqual([
      null,
      "2026-12-01",
      "2026-12-02",
      "2026-12-03",
      "2026-12-04",
      "2026-12-05",
      "2026-12-06",
    ]);
    expect(weeks.flat().filter(Boolean)).toHaveLength(31);
    expect(weeks.every((week) => week.length === 7)).toBe(true);
  });
  it("shifts months across years", () => {
    expect(shiftMonth(2026, 12, 1)).toEqual({ year: 2027, month: 1 });
    expect(shiftMonth(2027, 1, -1)).toEqual({ year: 2026, month: 12 });
  });
  it("converts instants to minutes within a Taipei day", () => {
    expect(minutesInDay("2026-12-16T01:30:00Z", "2026-12-16")).toBe(570);
    expect(minutesInDay("2026-12-15T23:00:00+08:00", "2026-12-16")).toBe(0);
    expect(minutesInDay("2026-12-17T09:00:00+08:00", "2026-12-16")).toBe(1440);
  });
});
