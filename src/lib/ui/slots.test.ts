import { describe, expect, it } from "vitest";
import {
  CELL_COUNT,
  MAX_CELLS,
  cellTime,
  cellsBetween,
  checkSelection,
  emptyPick,
  lengthLabel,
  minutesOf,
  pickCell,
  selectionTimes,
  setLength,
} from "./slots";

describe("slot grid", () => {
  it("covers 08:00–22:00 in 30-minute cells", () => {
    expect(CELL_COUNT).toBe(28);
    expect(cellTime(0)).toBe("08:00");
    expect(cellTime(1)).toBe("08:30");
    expect(cellTime(CELL_COUNT)).toBe("22:00");
  });

  it("starts with nothing selected", () => {
    expect(emptyPick.selection).toBeNull();
    expect(checkSelection(null, [], []).valid).toBe(false);
  });

  it("selects 30 minutes on the first click and extends on the second", () => {
    const first = pickCell(emptyPick, 12);
    expect(selectionTimes(first.selection)).toEqual({
      start: "14:00",
      end: "14:30",
    });
    expect(first.awaitingEnd).toBe(true);
    const second = pickCell(first, 15);
    expect(selectionTimes(second.selection)).toEqual({
      start: "14:00",
      end: "16:00",
    });
    expect(second.awaitingEnd).toBe(false);
  });

  it("restarts when the second click is before the start", () => {
    const state = pickCell(pickCell(emptyPick, 12), 4);
    expect(state.selection).toEqual({ start: 4, end: 5 });
    expect(state.awaitingEnd).toBe(true);
  });

  it("restarts after a completed selection", () => {
    const done = pickCell(pickCell(emptyPick, 2), 5);
    expect(pickCell(done, 20).selection).toEqual({ start: 20, end: 21 });
  });

  it("sets a quick length and clamps to 22:00", () => {
    const start = pickCell(emptyPick, 24);
    expect(setLength(start, 2).selection).toEqual({ start: 24, end: 26 });
    expect(setLength(start, 8).selection).toEqual({ start: 24, end: 28 });
    expect(setLength(emptyPick, 4)).toBe(emptyPick);
  });

  it("allows 30 minutes to 8 hours", () => {
    expect(checkSelection({ start: 0, end: 1 }, [], []).valid).toBe(true);
    expect(checkSelection({ start: 0, end: MAX_CELLS }, [], []).valid).toBe(
      true,
    );
    const tooLong = checkSelection({ start: 0, end: MAX_CELLS + 1 }, [], []);
    expect(tooLong.tooLong).toBe(true);
    expect(tooLong.valid).toBe(false);
  });

  it("rejects overlaps with approved bookings and warns on pending ones", () => {
    const conflict = checkSelection({ start: 2, end: 4 }, [3], []);
    expect(conflict.conflict).toBe(true);
    expect(conflict.valid).toBe(false);
    const pending = checkSelection({ start: 2, end: 4 }, [], [3]);
    expect(pending.pendingOverlap).toBe(true);
    expect(pending.valid).toBe(true);
  });

  it("maps half-open minute intervals to cells", () => {
    expect(cellsBetween(minutesOf("08:00"), minutesOf("10:00"))).toEqual([
      0, 1, 2, 3,
    ]);
    expect(cellsBetween(minutesOf("09:15"), minutesOf("09:45"))).toEqual([
      2, 3,
    ]);
    expect(cellsBetween(minutesOf("07:00"), minutesOf("08:00"))).toEqual([]);
    expect(cellsBetween(minutesOf("21:30"), minutesOf("23:00"))).toEqual([27]);
  });

  it("labels lengths in Chinese", () => {
    expect(lengthLabel(1)).toBe("30 分鐘");
    expect(lengthLabel(2)).toBe("1 小時");
    expect(lengthLabel(3)).toBe("1 小時 30 分鐘");
    expect(lengthLabel(16)).toBe("8 小時");
  });
});
