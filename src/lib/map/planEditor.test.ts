import { describe, expect, it } from "vitest";
import type { FloorPlan } from "./campus";
import {
  bodyOf,
  boxesOf,
  boxText,
  defaultCrop,
  doorNumber,
  draftBoxes,
  moveRect,
  panView,
  planId,
  placePlan,
  resizeRect,
  spanRect,
  wholeRect,
  zoomView,
} from "./planEditor";

const BOUNDS: [number, number, number, number] = [0, 0, 400, 300];

const plan: FloorPlan = {
  id: "ins-2f",
  label: "資工系館 2F",
  building_codes: ["INS"],
  floor: 2,
  view_box: [0, 0, 400, 300],
  shapes: [
    { kind: "room", x: 10, y: 10, w: 100, h: 80, label: "201" },
    { kind: "corridor", x: 0, y: 90, w: 400, h: 20, label: "" },
  ],
  rooms: [
    {
      code: "INS201",
      points: [
        [10, 10],
        [110, 10],
        [110, 90],
        [10, 90],
      ],
    },
    {
      code: "INS203",
      points: [
        [120, 10],
        [200, 10],
        [200, 90],
        [120, 90],
      ],
    },
  ],
};

describe("plan boxes", () => {
  it("joins each room to the shape it was drawn as", () => {
    const boxes = boxesOf(plan);
    expect(boxes.map((box) => [box.kind, box.code])).toEqual([
      ["room", "INS201"],
      ["corridor", ""],
      ["room", "INS203"],
    ]);
  });

  it("saves back what it loaded", () => {
    const body = bodyOf(
      {
        label: plan.label,
        building_codes: plan.building_codes,
        floor: 2,
        photo: null,
      },
      plan.view_box,
      boxesOf(plan),
    );
    expect(body.rooms).toEqual(plan.rooms);
    expect(body.shapes.slice(0, 2)).toEqual(plan.shapes);
    expect(body.shapes[2]).toEqual({
      kind: "room",
      x: 120,
      y: 10,
      w: 80,
      h: 80,
      label: "INS203",
    });
  });

  it("places only rooms with a code, and only on room-like kinds", () => {
    const [first, second] = draftBoxes([
      plan.rooms[0].points,
      plan.rooms[1].points,
    ]);
    second.kind = "wc";
    second.code = "INS203";
    const body = bodyOf(
      { label: "x", building_codes: ["INS"], floor: 2, photo: null },
      BOUNDS,
      [first, second],
    );
    expect(body.rooms).toEqual([]);
    first.code = "INS201";
    expect(
      bodyOf(
        { label: "x", building_codes: ["INS"], floor: 2, photo: null },
        BOUNDS,
        [first],
      ).rooms,
    ).toEqual([plan.rooms[0]]);
  });
});

describe("names", () => {
  it("makes a plan id from buildings and floor", () => {
    expect(planId(["INS", "EE2"], 2)).toBe("ins-ee2-2f");
    expect(planId(["ECG"], -1)).toBe("ecg-b1f");
  });
  it("replaces the plan of the same buildings and floor, whatever its id", () => {
    // ins-2f was moved to 3F after it was made: a new 2F is a new plan.
    const moved = { id: "ins-2f", building_codes: ["INS"], floor: 3 };
    const twin = { id: "ins-ee2-1f", building_codes: ["EE2", "INS"], floor: 1 };
    expect(placePlan(["INS"], 2, [moved, twin])).toEqual({
      id: "ins-2f-2",
      replaces: undefined,
    });
    expect(placePlan(["INS"], 3, [moved, twin])).toEqual({
      id: "ins-2f",
      replaces: moved,
    });
    expect(placePlan(["INS", "EE2"], 1, [moved, twin])).toEqual({
      id: "ins-ee2-1f",
      replaces: twin,
    });
    expect(placePlan(["ECG"], 1, [moved, twin])).toEqual({
      id: "ecg-1f",
      replaces: undefined,
    });
    const taken = [moved, { id: "ins-2f-2", building_codes: ["X"], floor: 9 }];
    expect(placePlan(["INS"], 2, taken).id).toBe("ins-2f-3");
  });
  it("reads the door number off a code", () => {
    expect(doorNumber("INS203", ["INS", "EE2"])).toBe("203");
    expect(doorNumber("EE2B01", ["INS", "EE2"])).toBe("B01");
    expect(doorNumber("ECG109", ["INS"])).toBe("ECG109");
    expect(doorNumber("ENG-201", ["ENG"])).toBe("201");
  });
});

describe("dragging", () => {
  it("draws a box either way and keeps it on the plan", () => {
    expect(spanRect([50, 60], [10, 20], BOUNDS)).toEqual({
      x: 10,
      y: 20,
      w: 40,
      h: 40,
    });
    expect(spanRect([380, 290], [450, 320], BOUNDS)).toEqual({
      x: 380,
      y: 290,
      w: 20,
      h: 10,
    });
  });
  it("moves a box up to the edge", () => {
    const box = { x: 10, y: 10, w: 100, h: 80 };
    expect(moveRect(box, -50, 5, BOUNDS)).toEqual({ ...box, x: 0, y: 15 });
    expect(moveRect(box, 500, 500, BOUNDS)).toEqual({
      ...box,
      x: 300,
      y: 220,
    });
  });
  it("resizes from a corner without turning inside out", () => {
    const box = { x: 10, y: 10, w: 100, h: 80 };
    expect(resizeRect(box, "se", [150, 120], BOUNDS)).toEqual({
      x: 10,
      y: 10,
      w: 140,
      h: 110,
    });
    expect(resizeRect(box, "nw", [200, 200], BOUNDS)).toEqual({
      x: 102,
      y: 82,
      w: 8,
      h: 8,
    });
  });
});

describe("crop", () => {
  it("rounds outwards to whole pixels", () => {
    expect(wholeRect({ x: 10.4, y: 20.6, w: 100.2, h: 50 })).toEqual([
      10, 20, 101, 51,
    ]);
  });
  it("frames the drafted rooms with a margin, inside the photo", () => {
    expect(
      defaultCrop(
        [
          { x: 100, y: 100, w: 200, h: 100 },
          { x: 400, y: 150, w: 100, h: 100 },
        ],
        [1000, 600],
      ),
    ).toEqual([40, 40, 520, 270]);
    expect(defaultCrop([{ x: 0, y: 0, w: 990, h: 590 }], [1000, 600])).toEqual([
      0, 0, 1000, 600,
    ]);
    expect(defaultCrop([], [1000, 600])).toEqual([0, 0, 1000, 600]);
  });
});

describe("zoom", () => {
  const all = { x: 0, y: 0, w: 400, h: 300 };
  it("zooms around a point and keeps the photo's shape", () => {
    expect(zoomView(all, BOUNDS, 2, [200, 150])).toEqual({
      x: 100,
      y: 75,
      w: 200,
      h: 150,
    });
    // Zooming at a corner keeps that corner in place.
    expect(zoomView(all, BOUNDS, 4, [0, 0])).toEqual({
      x: 0,
      y: 0,
      w: 100,
      h: 75,
    });
  });
  it("stops at 8x in and the whole photo out", () => {
    expect(zoomView(all, BOUNDS, 100, [200, 150]).w).toBe(50);
    expect(
      zoomView({ x: 100, y: 75, w: 200, h: 150 }, BOUNDS, 0.1, [0, 0]),
    ).toEqual(all);
  });
  it("pans up to the edge only", () => {
    const view = { x: 100, y: 75, w: 200, h: 150 };
    expect(panView(view, BOUNDS, -500, 20)).toEqual({ ...view, x: 0, y: 95 });
    expect(panView(view, BOUNDS, 500, 500)).toEqual({
      ...view,
      x: 200,
      y: 150,
    });
  });
});

describe("boxText", () => {
  it("names a stair, a toilet and the like by their kind", () => {
    expect(boxText({ kind: "wc", code: "" }, ["INS"])).toBe("廁所");
    expect(boxText({ kind: "stair", code: "" }, ["INS"])).toBe("樓梯");
    expect(boxText({ kind: "elev", code: "" }, ["INS"])).toBe("電梯");
    expect(boxText({ kind: "corridor", code: "" }, ["INS"])).toBe("走廊");
    expect(boxText({ kind: "entry", code: "" }, ["INS"])).toBe("出入口");
  });

  it("gives a room its door number, and nothing before it has one", () => {
    expect(boxText({ kind: "room", code: "INS203" }, ["INS"])).toBe("203");
    expect(boxText({ kind: "space", code: "INS101" }, ["INS"])).toBe("101");
    expect(boxText({ kind: "room", code: "" }, ["INS"])).toBe("");
    expect(boxText({ kind: "closed", code: "" }, ["INS"])).toBe("");
  });
});
