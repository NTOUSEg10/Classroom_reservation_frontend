import { describe, expect, it } from "vitest";
import { PERIODS, periodRange, periodsIn, pickPeriod } from "./periods";
import { minutesOf as m } from "./slots";

describe("class periods as quick picks", () => {
  it("lists 第 1–11 節 with their times", () => {
    expect(PERIODS).toHaveLength(11);
    expect(PERIODS[3]).toEqual({
      number: 4,
      start: m("11:15"),
      end: m("12:05"),
    });
    expect(PERIODS[10]).toEqual({
      number: 11,
      start: m("18:30"),
      end: m("19:20"),
    });
  });
  it("picks one period, then extends to a later one", () => {
    const first = pickPeriod(null, 2);
    expect(first).toEqual({
      window: { start: m("10:20"), end: m("11:10") },
      anchor: 2,
    });
    expect(pickPeriod(first.anchor, 3)).toEqual({
      window: { start: m("10:20"), end: m("12:05") },
      anchor: null,
    });
  });
  it("starts over on an earlier period or after a finished range", () => {
    expect(pickPeriod(4, 1).window).toEqual({
      start: m("09:20"),
      end: m("10:10"),
    });
    expect(pickPeriod(null, 6).anchor).toBe(6);
  });
  it("lights the periods inside a window", () => {
    expect(periodsIn({ start: m("10:20"), end: m("12:05") })).toEqual([3, 4]);
    expect(periodsIn({ start: m("10:30"), end: m("12:05") })).toEqual([4]);
    expect(periodsIn(null)).toEqual([]);
  });
});

describe("periodRange", () => {
  it("finds the periods a window was built from", () => {
    expect(periodRange({ start: 730, end: 840 })).toEqual([4, 5]);
    expect(periodRange({ start: 500, end: 550 })).toEqual([0, 0]);
  });
  it("rejects windows off the period bounds", () => {
    expect(periodRange({ start: 730, end: 845 })).toBeNull();
    expect(periodRange({ start: 790, end: 780 })).toBeNull();
    expect(periodRange(null)).toBeNull();
  });
});
