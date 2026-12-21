import { describe, expect, it } from "vitest";
import {
  clampView,
  fitInset,
  fitView,
  labelSize,
  mergeBadges,
  placeOf,
  plansOf,
  refOfRoom,
  roomLook,
  roomNumber,
  scaleLength,
  zoomView,
  zoomWithin,
  type FloorPlan,
} from "./campus";

const refs = ["INS", "EE2", "EE1", "ECG", "CC3", "LIB"];

describe("refOfRoom", () => {
  it("finds the building from the room code", () => {
    expect(refOfRoom("INS203", refs)).toBe("INS");
    expect(refOfRoom("ee2207", refs)).toBe("EE2");
    expect(refOfRoom("ECGB101", refs)).toBe("ECG");
    expect(refOfRoom("CC3301", refs)).toBe("CC3");
  });
  it("takes a hyphen between the code and the number", () => {
    expect(refOfRoom("ENG-201", [...refs, "ENG"])).toBe("ENG");
    expect(refOfRoom("eng-b01", [...refs, "ENG"])).toBe("ENG");
    expect(roomNumber("ENG-201", "ENG")).toBe("201");
    expect(roomNumber("INS203", "INS")).toBe("203");
    // The campus map's own CE- (工學院大樓) still wins for CE-001.
    expect(refOfRoom("CE-001", ["CE", "CE-"])).toBe("CE-");
    expect(roomNumber("CE-001", "CE-")).toBe("001");
  });
  it("needs a room number right after the code", () => {
    expect(refOfRoom("ENG-201", refs)).toBeUndefined();
    expect(refOfRoom("INS-X01", refs)).toBeUndefined();
    expect(refOfRoom("INSX01", refs)).toBeUndefined();
    expect(refOfRoom("LIBRARY", refs)).toBeUndefined();
  });
});

const plan = (id: string, floor: number, codes: string[]): FloorPlan => ({
  id,
  label: id,
  building_codes: codes,
  floor,
  view_box: [0, 0, 100, 100],
  shapes: [],
  rooms: [
    {
      code: `${codes[0]}${floor}03`,
      points: [
        [0, 0],
        [1, 0],
        [1, 1],
        [0, 1],
      ],
    },
  ],
});

describe("plans", () => {
  const plans = [plan("b", 2, ["INS", "EE2"]), plan("a", 1, ["INS"])];
  it("lists a building's plans by floor", () => {
    expect(plansOf(plans, "INS").map((p) => p.floor)).toEqual([1, 2]);
    expect(plansOf(plans, "EE2").map((p) => p.id)).toEqual(["b"]);
    expect(plansOf(plans, "ECG")).toEqual([]);
  });
  it("finds where a room was placed", () => {
    expect(placeOf(plans, "ins203")?.plan.id).toBe("b");
    expect(placeOf(plans, "INS205")).toBeUndefined();
  });
});

describe("roomLook", () => {
  const room = { active: true, available: true };
  it("follows the search", () => {
    expect(roomLook(room, true, false)).toBe("ok");
    expect(roomLook(room, true, true)).toBe("wait");
    expect(roomLook({ active: true, available: false }, true, false)).toBe(
      "busy",
    );
    expect(roomLook(room, false, false)).toBe("nomatch");
    expect(roomLook({ active: false }, true, false)).toBe("nomatch");
    expect(roomLook(undefined, false, false)).toBe("none");
  });
});

describe("view rules", () => {
  const bounds = { x: 0, y: 0, w: 1200, h: 400 };
  it("keeps the centre on the map, so edges can reach the middle", () => {
    const view = clampView({ x: -500, y: -300, w: 200, h: 150 }, bounds, 40);
    expect(view.x + view.w / 2).toBe(0);
    expect(view.y + view.h / 2).toBe(0);
    const far = clampView({ x: 1150, y: 350, w: 200, h: 150 }, bounds, 40);
    expect(far.x + far.w / 2).toBe(1200);
    expect(far.y + far.h / 2).toBe(400);
  });
  it("limits zoom both ways and keeps the aspect", () => {
    const tiny = clampView({ x: 100, y: 100, w: 4, h: 3 }, bounds, 40);
    expect(tiny.w).toBe(40);
    expect(tiny.h).toBe(30);
    const huge = clampView({ x: 0, y: 0, w: 9000, h: 6750 }, bounds, 40);
    expect(huge.w).toBe(1200);
  });
  it("stops at the zoom limit without sliding", () => {
    const view = { x: 0, y: 0, w: 1200, h: 900 };
    const wide = { x: 0, y: 0, w: 1200, h: 400 };
    expect(zoomWithin(view, wide, 40, 1.5, 0.9, 0.9)).toBe(view);
    const near = { x: 100, y: 100, w: 40, h: 30 };
    expect(zoomWithin(near, wide, 40, 0.5, 0.1, 0.1)).toBe(near);
    const partly = zoomWithin(
      { x: 0, y: 0, w: 1000, h: 750 },
      wide,
      40,
      2,
      0,
      0,
    );
    expect(partly.w).toBe(1200);
    expect(partly.x).toBe(0);
  });
  it("merges badges that would overlap", () => {
    const badges = [
      { x: 0, y: 0, count: 3, refs: ["INS"] },
      { x: 20, y: 5, count: 4, refs: ["EE2"] },
      { x: 400, y: 0, count: 1, refs: ["TEC"] },
    ];
    const far = mergeBadges(badges, 2);
    expect(far).toHaveLength(2);
    expect(far[0]).toMatchObject({
      x: 10,
      y: 2.5,
      count: 7,
      refs: ["INS", "EE2"],
    });
    expect(mergeBadges(badges, 0.2)).toHaveLength(3);
  });
  it("zooms around the pointer", () => {
    const view = zoomView({ x: 0, y: 0, w: 100, h: 100 }, 0.5, 1, 1);
    expect(view).toEqual({ x: 50, y: 50, w: 50, h: 50 });
  });
  it("fits a box at the frame's aspect", () => {
    const view = fitView([0, 0, 100, 10], 0.5, 0);
    expect(view.w).toBe(100);
    expect(view.h).toBe(50);
    expect(view.y).toBe(-20);
  });
  it("picks a round scale length", () => {
    expect(scaleLength(1).metres).toBe(50);
    expect(scaleLength(10).metres).toBe(500);
    expect(scaleLength(0.05).metres).toBe(5);
  });
});

describe("fitInset", () => {
  it("fits the box inside the frame minus the overlay insets", () => {
    // 400×400 px frame, 60 px taken on the left, 40 on the right and top.
    const view = fitInset([0, 0, 300, 100], 400, 400, {
      left: 60,
      right: 40,
      top: 40,
      bottom: 0,
    });
    const s = view.w / 400; // map units per px
    expect(view.h / s).toBeCloseTo(400);
    // the box's edges land on the free area's edges (width is the tight side)
    expect((0 - view.x) / s).toBeCloseTo(60);
    expect((300 - view.x) / s).toBeCloseTo(400 - 40);
    // and it sits in the middle of the free height
    const top = (0 - view.y) / s;
    const bottom = (100 - view.y) / s;
    expect((top + bottom) / 2).toBeCloseTo(40 + 360 / 2);
  });
  it("adds the margin around the box", () => {
    const tight = fitInset([0, 0, 100, 100], 200, 200, {});
    const loose = fitInset([0, 0, 100, 100], 200, 200, {}, 0.1);
    expect(loose.w).toBeCloseTo(tight.w * 1.2);
  });
});

describe("labelSize", () => {
  it("keeps the usual size where the label fits", () => {
    expect(labelSize("401", 170, 141, 30)).toBe(30);
  });

  it("shrinks to fit a narrow room rather than drop the label", () => {
    // 402 on ECG 4F: 53 wide; at 30 the number would spill out.
    const size = labelSize("402", 53, 142, 30);
    expect(size).toBeLessThan(30);
    expect(size * 3 * 0.56).toBeLessThanOrEqual(53 * 0.86 + 1e-9);
  });

  it("fits a short, wide room by its height", () => {
    expect(labelSize("413", 300, 20, 30)).toBeCloseTo(12);
  });

  it("gives Chinese a full em per character", () => {
    expect(labelSize("廁所", 50, 100, 30)).toBeCloseTo(21.5);
  });
});
