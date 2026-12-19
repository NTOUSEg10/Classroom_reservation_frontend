import { describe, expect, it } from "vitest";
import {
  occupiedWithin,
  DAY_END,
  DAY_START,
  checkWindow,
  clockOf,
  lengthLabel,
  minutesOf,
  segments,
  withLength,
  type Span,
} from "./slots";

const m = minutesOf;
const spans: Span[] = [
  { from: m("09:10"), to: m("10:00"), kind: "busy" },
  { from: m("10:45"), to: m("11:15"), kind: "busy" },
  { from: m("13:20"), to: m("14:30"), kind: "pending" },
];

describe("times in minutes", () => {
  it("converts between HH:MM and minutes", () => {
    expect(minutesOf("08:10")).toBe(490);
    expect(clockOf(490)).toBe("08:10");
    expect(clockOf(DAY_END)).toBe("22:00");
    expect(clockOf(702.611)).toBe("11:43");
    expect(clockOf(719.6)).toBe("12:00");
  });
  it("labels lengths in hours and minutes", () => {
    expect(lengthLabel(30)).toBe("30 分鐘");
    expect(lengthLabel(60)).toBe("1 小時");
    expect(lengthLabel(100)).toBe("1 小時 40 分鐘");
  });
  it("sets a length from the start, clipped to closing time", () => {
    expect(withLength(m("10:20"), 60)).toEqual({
      start: m("10:20"),
      end: m("11:20"),
    });
    expect(withLength(m("21:20"), 120).end).toBe(DAY_END);
  });
});

describe("checking a window against the day", () => {
  it("needs a window", () => {
    expect(checkWindow(null, spans).valid).toBe(false);
  });
  it("accepts a free window that touches a booking edge", () => {
    // 11:15 is when the 10:45 booking ends: a window from 11:20 fits.
    expect(
      checkWindow({ start: m("11:20"), end: m("12:30") }, spans).valid,
    ).toBe(true);
    expect(
      checkWindow({ start: m("10:00"), end: m("10:40") }, spans).valid,
    ).toBe(true);
  });
  it("allows submission but flags overlap with an approved booking", () => {
    const check = checkWindow({ start: m("11:00"), end: m("12:00") }, spans);
    expect(check.conflict).toBe(true);
    expect(check.valid).toBe(true);
  });
  it("allows but flags overlap with someone's pending request", () => {
    const check = checkWindow({ start: m("14:00"), end: m("15:00") }, spans);
    expect(check.pendingOverlap).toBe(true);
    expect(check.valid).toBe(true);
  });
  it("blocks a closure overlap and allows windows touching either edge", () => {
    const closures: Span[] = [{ from: 600, to: 660, kind: "closure" }];
    expect(checkWindow({ start: 595, end: 630 }, closures)).toMatchObject({
      closureOverlap: true,
      valid: false,
    });
    expect(checkWindow({ start: 570, end: 600 }, closures).valid).toBe(true);
    expect(checkWindow({ start: 660, end: 690 }, closures).valid).toBe(true);
  });
  it("enforces 30 minutes to 8 hours", () => {
    expect(
      checkWindow({ start: m("15:00"), end: m("15:20") }, spans).tooShort,
    ).toBe(true);
    expect(
      checkWindow({ start: m("08:00"), end: m("16:10") }, []).tooLong,
    ).toBe(true);
  });
  it("rejects a start that is already over", () => {
    const check = checkWindow(
      { start: m("10:00"), end: m("10:40") },
      [],
      m("10:12"),
    );
    expect(check.past).toBe(true);
    expect(check.valid).toBe(false);
  });
});

describe("segments of the day for drawing and hover", () => {
  it("partitions 08:00–22:00 at true minutes, approved over pending", () => {
    const parts = segments(
      [...spans, { from: m("13:00"), to: m("13:40"), kind: "busy" }],
      m("08:30"),
    );
    expect(parts[0]).toEqual({ from: DAY_START, to: m("08:30"), kind: "past" });
    expect(parts.at(-1)).toEqual({
      from: m("14:30"),
      to: DAY_END,
      kind: "free",
    });
    expect(parts).toContainEqual({
      from: m("10:45"),
      to: m("11:15"),
      kind: "busy",
    });
    expect(parts).toContainEqual({
      from: m("13:00"),
      to: m("13:40"),
      kind: "busy",
    });
    expect(parts).toContainEqual({
      from: m("13:40"),
      to: m("14:30"),
      kind: "pending",
    });
    const covered = parts.reduce((sum, part) => sum + part.to - part.from, 0);
    expect(covered).toBe(DAY_END - DAY_START);
  });
  it("merges neighbours of the same kind", () => {
    const parts = segments([
      { from: m("09:00"), to: m("10:00"), kind: "busy" },
      { from: m("10:00"), to: m("11:00"), kind: "busy" },
    ]);
    expect(parts).toContainEqual({
      from: m("09:00"),
      to: m("11:00"),
      kind: "busy",
    });
  });
});

describe("visible bookings inside a pick", () => {
  it("draws a closure over courses and bookings, clipped to the selection", () => {
    const parts = segments([
      { from: 540, to: 675, kind: "busy" },
      { from: 570, to: 675, kind: "course" },
      { from: 600, to: 660, kind: "closure" },
    ]);
    expect(occupiedWithin(parts, { start: 615, end: 690 })).toEqual([
      { kind: "closure", from: 615, to: 660 },
      { kind: "course", from: 660, to: 675 },
    ]);
  });

  it("clips both statuses to the pick and shows approved over pending", () => {
    const parts = segments([
      { from: 540, to: 660, kind: "busy" },
      { from: 600, to: 720, kind: "pending" },
      { from: 690, to: 750, kind: "pending" },
    ]);
    expect(occupiedWithin(parts, { start: 570, end: 735 })).toEqual([
      { kind: "busy", from: 570, to: 660 },
      { kind: "pending", from: 660, to: 735 },
    ]);
  });
  it("leaves gaps and touching edges clear, and draws nothing without a pick", () => {
    const parts = segments([
      { from: 540, to: 600, kind: "busy" },
      { from: 600, to: 630, kind: "pending" },
      { from: 660, to: 690, kind: "busy" },
    ]);
    expect(occupiedWithin(parts, { start: 600, end: 720 })).toEqual([
      { kind: "pending", from: 600, to: 630 },
      { kind: "busy", from: 660, to: 690 },
    ]);
    expect(occupiedWithin(parts, null)).toEqual([]);
  });
});
