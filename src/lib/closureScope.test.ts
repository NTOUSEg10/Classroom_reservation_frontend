import { describe, expect, it } from "vitest";
import { closureScope } from "./closureScope";

const room = (id: string, building: string) => ({
  id,
  building,
  code: id.toUpperCase(),
  name: id,
  active: true,
  released_at: null,
});
const open = [
  room("a1", "資工系館"),
  room("a2", "資工系館"),
  room("b1", "電資大樓"),
];

describe("closureScope", () => {
  it("names a batch by the scope it was set with", () => {
    const later = [...open, room("c1", "新館")];
    const all = { rooms: open, scope: "all" as const, scope_building: null };
    expect(closureScope(all, later).label).toBe("全校教室");
    const picked = {
      rooms: open.slice(0, 2),
      scope: "rooms" as const,
      scope_building: null,
    };
    expect(closureScope(picked, open)).toEqual({
      label: "2 間教室",
      rooms: "A1・a1\nA2・a2",
    });
    const building = {
      rooms: open.slice(0, 1),
      scope: "building" as const,
      scope_building: "資工系館",
    };
    expect(closureScope(building, open).label).toBe("資工系館");
  });

  it("reads older batches off their rooms", () => {
    const old = { scope: null, scope_building: null };
    expect(closureScope({ ...old, rooms: open }, open).label).toBe("全校教室");
    expect(closureScope({ ...old, rooms: open.slice(0, 2) }, open).label).toBe(
      "資工系館",
    );
    expect(closureScope({ ...old, rooms: open.slice(2) }, open).label).toBe(
      "1 間教室",
    );
  });
});
