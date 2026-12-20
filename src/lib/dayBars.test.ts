import { describe, expect, it } from "vitest";
import { covers, keptFrom } from "./dayBars";

const day = "2026-12-21";

describe("day bars kept for reuse", () => {
  it("covers the rooms the last answer had, empty days included", () => {
    const kept = keptFrom(day, { a: { items: [] }, b: { items: [] } });
    expect(covers(kept, day, [{ id: "a" }, { id: "b" }])).toBe(true);
  });

  it("does not cover a room that answer left out", () => {
    // Switched off at the last round, or seen only by the room list.
    const kept = keptFrom(day, { a: { items: [] } });
    expect(covers(kept, day, [{ id: "a" }, { id: "b" }])).toBe(false);
  });

  it("covers nothing on another day or after a failed request", () => {
    const kept = keptFrom(day, { a: { items: [] } });
    expect(covers(kept, "2026-12-22", [{ id: "a" }])).toBe(false);
    expect(covers(keptFrom(day, null), day, [{ id: "a" }])).toBe(false);
  });
});
