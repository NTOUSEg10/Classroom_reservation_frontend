import { describe, expect, it } from "vitest";
import type { Reservation } from "#lib/types.ts";
import { overlappingIds } from "./overlaps";

const record = (id: string, room: string, start: string, end: string) =>
  ({
    id,
    room_id: room,
    starts_at: `2026-12-18T${start}:00+08:00`,
    ends_at: `2026-12-18T${end}:00+08:00`,
  }) as Reservation;

describe("overlappingIds", () => {
  it("flags requests that overlap in the same room", () => {
    const ids = overlappingIds([
      record("a", "r1", "14:00", "16:00"),
      record("b", "r1", "15:00", "17:00"),
      record("c", "r2", "15:00", "17:00"),
    ]);
    expect([...ids].sort()).toEqual(["a", "b"]);
  });
  it("treats touching intervals as free (half-open)", () => {
    expect(
      overlappingIds([
        record("a", "r1", "14:00", "16:00"),
        record("b", "r1", "16:00", "17:00"),
      ]).size,
    ).toBe(0);
  });
});
