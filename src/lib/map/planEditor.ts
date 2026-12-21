import type { FloorPlan, PlanShape, Point, ShapeKind } from "./campus";

/** One box on the plan being drawn; rooms carry the code they stand for. */
export interface Box {
  key: number;
  kind: ShapeKind;
  x: number;
  y: number;
  w: number;
  h: number;
  label: string;
  code: string;
}
export type Rect = Pick<Box, "x" | "y" | "w" | "h">;
export type Corner = "nw" | "ne" | "se" | "sw";

/** Saved with PUT /api/admin/floor-plans/{id}. */
export interface PlanBody {
  label: string;
  building_codes: string[];
  floor: number;
  view_box: [number, number, number, number];
  shapes: PlanShape[];
  rooms: { code: string; points: Point[] }[];
  photo: string | null;
}

export const KINDS: { value: ShapeKind; label: string }[] = [
  { value: "room", label: "教室" },
  { value: "space", label: "其他空間" },
  { value: "closed", label: "不開放借用" },
  { value: "wc", label: "廁所" },
  { value: "stair", label: "樓梯" },
  { value: "elev", label: "電梯" },
  { value: "corridor", label: "走廊" },
  { value: "entry", label: "出入口" },
];
/** Kinds a bookable room can be placed on. */
export const holdsRoom = (kind: ShapeKind) =>
  kind === "room" || kind === "space";

let nextKey = 1;
export const newKey = () => nextKey++;

const round = (value: number) => Math.round(value * 10) / 10;

export function corners(rect: Rect): Point[] {
  const { x, y, w, h } = rect;
  return [
    [round(x), round(y)],
    [round(x + w), round(y)],
    [round(x + w), round(y + h)],
    [round(x), round(y + h)],
  ];
}

/** The box around a polygon (rooms are saved as 4 corners). */
export function rectOf(points: Point[]): Rect {
  const xs = points.map((point) => point[0]);
  const ys = points.map((point) => point[1]);
  const x = Math.min(...xs);
  const y = Math.min(...ys);
  return { x, y, w: Math.max(...xs) - x, h: Math.max(...ys) - y };
}

const near = (a: Rect, b: Rect) =>
  Math.abs(a.x - b.x) < 1 &&
  Math.abs(a.y - b.y) < 1 &&
  Math.abs(a.w - b.w) < 1 &&
  Math.abs(a.h - b.h) < 1;

/** A saved plan back into boxes: each room joins the shape it was drawn as. */
export function boxesOf(plan: FloorPlan): Box[] {
  const boxes: Box[] = plan.shapes.map((shape) => ({
    key: newKey(),
    ...shape,
    code: "",
  }));
  for (const room of plan.rooms) {
    const rect = rectOf(room.points);
    const home = boxes.find(
      (box) => !box.code && holdsRoom(box.kind) && near(box, rect),
    );
    if (home) home.code = room.code;
    else
      boxes.push({
        key: newKey(),
        kind: "room",
        ...rect,
        label: room.code,
        code: room.code,
      });
  }
  return boxes;
}

/** Detected candidates from the photo upload: unnamed rooms. */
export const draftBoxes = (rooms: Point[][]): Box[] =>
  rooms.map((points) => ({
    key: newKey(),
    kind: "room",
    ...rectOf(points),
    label: "",
    code: "",
  }));

export function bodyOf(
  meta: Pick<PlanBody, "label" | "building_codes" | "floor" | "photo">,
  viewBox: PlanBody["view_box"],
  boxes: Box[],
): PlanBody {
  return {
    ...meta,
    view_box: viewBox,
    shapes: boxes.map((box) => ({
      kind: box.kind,
      x: round(box.x),
      y: round(box.y),
      w: round(box.w),
      h: round(box.h),
      label: box.label.trim(),
    })),
    rooms: boxes
      .filter((box) => box.code && holdsRoom(box.kind))
      .map((box) => ({ code: box.code, points: corners(box) })),
  };
}

/** ins-ee2-2f, ecg-b1f: the plan id the editor picks for a new plan. */
export function planId(codes: string[], floor: number) {
  const level = floor < 0 ? `b${-floor}` : `${floor}`;
  return `${codes.join("-").toLowerCase()}-${level}f`;
}

type Placed = Pick<FloorPlan, "id" | "building_codes" | "floor">;

/**
 * Where a new plan goes: over the saved plan of the same buildings and
 * floor (ids stay put when a plan's floor is changed later, so the id alone
 * says nothing), or else under a fresh id.
 */
export function placePlan<T extends Placed>(
  codes: string[],
  floor: number,
  others: T[],
): { id: string; replaces: T | undefined } {
  const same = (a: string[], b: string[]) =>
    a.length === b.length && a.every((code) => b.includes(code));
  const replaces = others.find(
    (other) => other.floor === floor && same(other.building_codes, codes),
  );
  if (replaces) return { id: replaces.id, replaces };
  const base = planId(codes, floor);
  const used = new Set(others.map((other) => other.id));
  let id = base;
  for (let n = 2; used.has(id); n++) id = `${base}-${n}`;
  return { id, replaces: undefined };
}

/** The room number shown on the door: INS203 → 203. */
export function doorNumber(code: string, buildingCodes: string[]) {
  const ref = buildingCodes.find((item) => code.startsWith(item));
  return ref ? code.slice(ref.length).replace(/^-/, "") : code;
}

/** Kinds whose box says what it is: a stair is marked 樓梯 on the plan. */
const NAMED: Partial<Record<ShapeKind, string>> = {
  wc: "廁所",
  stair: "樓梯",
  elev: "電梯",
  corridor: "走廊",
  entry: "出入口",
};

/**
 * The text a box gets unless someone typed another: its kind's name, or for
 * a room the door number of the room it stands for.
 */
export function boxText(
  box: Pick<Box, "kind" | "code">,
  buildingCodes: string[],
) {
  return (
    NAMED[box.kind] ?? (box.code ? doorNumber(box.code, buildingCodes) : "")
  );
}

const MIN_SIDE = 8;

/** A box dragged out from one point to another, kept inside the plan. */
export function spanRect(
  from: Point,
  to: Point,
  bounds: [number, number, number, number],
): Rect {
  const [bx, by, bw, bh] = bounds;
  const clampX = (value: number) => Math.min(bx + bw, Math.max(bx, value));
  const clampY = (value: number) => Math.min(by + bh, Math.max(by, value));
  const x0 = clampX(Math.min(from[0], to[0]));
  const y0 = clampY(Math.min(from[1], to[1]));
  const x1 = clampX(Math.max(from[0], to[0]));
  const y1 = clampY(Math.max(from[1], to[1]));
  return { x: x0, y: y0, w: x1 - x0, h: y1 - y0 };
}
export const bigEnough = (rect: Rect) =>
  rect.w >= MIN_SIDE && rect.h >= MIN_SIDE;

/** Moved by (dx, dy), stopping at the plan's edge. */
export function moveRect(
  rect: Rect,
  dx: number,
  dy: number,
  bounds: [number, number, number, number],
): Rect {
  const [bx, by, bw, bh] = bounds;
  return {
    ...rect,
    x: Math.min(bx + bw - rect.w, Math.max(bx, rect.x + dx)),
    y: Math.min(by + bh - rect.h, Math.max(by, rect.y + dy)),
  };
}

/** One corner dragged to a point; the opposite corner stays put. */
export function resizeRect(
  rect: Rect,
  corner: Corner,
  to: Point,
  bounds: [number, number, number, number],
): Rect {
  const fixed: Point = [
    corner.includes("w") ? rect.x + rect.w : rect.x,
    corner.includes("n") ? rect.y + rect.h : rect.y,
  ];
  // Never flip through the fixed corner: stop MIN_SIDE short of it.
  const x = corner.includes("w")
    ? Math.min(to[0], fixed[0] - MIN_SIDE)
    : Math.max(to[0], fixed[0] + MIN_SIDE);
  const y = corner.includes("n")
    ? Math.min(to[1], fixed[1] - MIN_SIDE)
    : Math.max(to[1], fixed[1] + MIN_SIDE);
  return spanRect(fixed, [x, y], bounds);
}

/** A crop on whole pixels, so the line art lines up with the boxes. */
export function wholeRect(rect: Rect): [number, number, number, number] {
  const x = Math.floor(rect.x);
  const y = Math.floor(rect.y);
  return [x, y, Math.ceil(rect.x + rect.w) - x, Math.ceil(rect.y + rect.h) - y];
}

/**
 * Where to crop a new plan: around the drafted rooms with a margin (the
 * building, without the sign's legend and title block), else the whole photo.
 */
export function defaultCrop(
  boxes: Rect[],
  size: [number, number],
): [number, number, number, number] {
  const [width, height] = size;
  if (!boxes.length) return [0, 0, width, height];
  const margin = Math.round(Math.max(width, height) * 0.06);
  const x0 = Math.min(...boxes.map((box) => box.x)) - margin;
  const y0 = Math.min(...boxes.map((box) => box.y)) - margin;
  const x1 = Math.max(...boxes.map((box) => box.x + box.w)) + margin;
  const y1 = Math.max(...boxes.map((box) => box.y + box.h)) + margin;
  return wholeRect(spanRect([x0, y0], [x1, y1], [0, 0, width, height]));
}

export const MAX_ZOOM = 8;

/** The part of the photo in view, kept inside it and at the photo's shape. */
function keepInside(view: Rect, bounds: [number, number, number, number]) {
  const [bx, by, bw, bh] = bounds;
  return {
    ...view,
    x: Math.min(bx + bw - view.w, Math.max(bx, view.x)),
    y: Math.min(by + bh - view.h, Math.max(by, view.y)),
  };
}

/** Zoomed in by factor (out below 1), the point `at` staying put. */
export function zoomView(
  view: Rect,
  bounds: [number, number, number, number],
  factor: number,
  at: Point,
): Rect {
  const [, , bw, bh] = bounds;
  const w = Math.min(bw, Math.max(bw / MAX_ZOOM, view.w / factor));
  const scale = w / view.w;
  return keepInside(
    {
      x: at[0] - (at[0] - view.x) * scale,
      y: at[1] - (at[1] - view.y) * scale,
      w,
      h: (w * bh) / bw,
    },
    bounds,
  );
}

/** Slid by (dx, dy) plan units, stopping at the photo's edge. */
export const panView = (
  view: Rect,
  bounds: [number, number, number, number],
  dx: number,
  dy: number,
): Rect => keepInside({ ...view, x: view.x + dx, y: view.y + dy }, bounds);
