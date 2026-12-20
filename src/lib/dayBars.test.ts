import { describe, expect, it } from "vitest";
import { cacheDay, cachedFor } from "./dayBars";

const day = "2026-12-21";
const empty = { items: [] };

describe("kept day bars", () => {
  it("answers for the rooms it holds, empty days included", () => {
    const found = { a: empty, b: empty };
    expect(
      cachedFor(cacheDay(day, found), day, [{ id: "a" }, { id: "b" }]),
    ).toBe(found);
  });

  it("keeps rooms the room list did not show yet", () => {
    // Seen only by the day bar request: later searches still find them.
    const cache = cacheDay(day, { a: empty, c: empty });
    expect(cachedFor(cache, day, [{ id: "a" }, { id: "c" }])).not.toBeNull();
  });

  it("answers nothing when a room is missing from it", () => {
    // Switched off at the last request, or seen only by the room list.
    const cache = cacheDay(day, { a: empty });
    expect(cachedFor(cache, day, [{ id: "a" }, { id: "b" }])).toBeNull();
  });

  it("answers nothing on another day or after a failed request", () => {
    expect(
      cachedFor(cacheDay(day, { a: empty }), "2026-12-22", [{ id: "a" }]),
    ).toBeNull();
    expect(cachedFor(cacheDay(day, null), day, [{ id: "a" }])).toBeNull();
  });
});
