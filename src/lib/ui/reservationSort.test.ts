import { describe, expect, it } from "vitest";
import type { Reservation } from "#lib/types.ts";
import { sortReservations } from "./reservationSort";
import { clampOffset } from "./paging";

const r = (id: string, start: string, created: string) =>
  ({
    id,
    starts_at: `2026-12-${start}:00+08:00`,
    ends_at: `2026-12-${start.slice(0, 2)}T23:00:00+08:00`,
    created_at: `2026-12-${created}T09:00:00+08:00`,
  }) as Reservation;

const list = [
  r("past", "10T10:00", "01"),
  r("later", "20T10:00", "05"),
  r("soon", "17T10:00", "09"),
  r("older", "05T10:00", "03"),
];
const now = new Date("2026-12-16T12:00:00+08:00").getTime();
const ids = (items: Reservation[]) => items.map((item) => item.id);

describe("sortReservations", () => {
  it("puts upcoming first (soonest), then past (latest)", () => {
    expect(ids(sortReservations(list, "upcoming", now))).toEqual([
      "soon",
      "later",
      "past",
      "older",
    ]);
  });
  it("sorts by request time and by date", () => {
    expect(ids(sortReservations(list, "created"))).toEqual([
      "soon",
      "later",
      "older",
      "past",
    ]);
    expect(ids(sortReservations(list, "date-asc"))[0]).toBe("older");
    expect(ids(sortReservations(list, "date-desc"))[0]).toBe("later");
  });
});

describe("clampOffset", () => {
  it("keeps a valid page and steps back past the end", () => {
    expect(clampOffset(20, 10, 35)).toBe(20);
    expect(clampOffset(30, 10, 30)).toBe(20);
    expect(clampOffset(0, 10, 0)).toBe(0);
  });
});
