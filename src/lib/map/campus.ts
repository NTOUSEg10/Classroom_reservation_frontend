// Campus map and floor plans: data shapes and the pure rules behind the
// map component (which building a room is in, how its plan shows it, how far
// the view may pan). Kept apart from the component so they can be tested.

/** static/map/campus.json, generated from OpenStreetMap (metres). */
export interface CampusData {
  view_box: [number, number, number, number];
  attribution: string;
  sea: string[];
  roads: [string, number][];
  pitches: string[];
  buildings: CampusBuilding[];
}
export interface CampusBuilding {
  ref: string | null;
  name: string | null;
  d: string;
  out: boolean;
  box: [number, number, number, number];
}

export type ShapeKind =
  "room" | "space" | "closed" | "corridor" | "stair" | "elev" | "wc" | "entry";
export interface PlanShape {
  kind: ShapeKind;
  x: number;
  y: number;
  w: number;
  h: number;
  label: string;
}
export type Point = [number, number];
/** GET /api/floor-plans: one traced floor, shared by its buildings. */
export interface FloorPlan {
  id: string;
  label: string;
  building_codes: string[];
  floor: number;
  view_box: [number, number, number, number];
  shapes: PlanShape[];
  rooms: { code: string; points: Point[] }[];
  /** The squared-up photo it was traced on (admins only can open it). */
  photo?: string | null;
  /** Line art drawn from that photo, cut to view_box (a same-origin URL). */
  lines?: string | null;
}

/**
 * The map building a room code belongs to: the longest known code it starts
 * with, followed by the room number (a digit, or B for a basement), with or
 * without a hyphen between.
 * INS203 → INS, EE2B01 → EE2, ECGB101 → ECG, ENG-201 → ENG; INSX01 → undefined.
 */
export function refOfRoom(code: string, refs: Iterable<string>) {
  const upper = code.trim().toUpperCase();
  let best: string | undefined;
  for (const ref of refs) {
    if (!upper.startsWith(ref) || !/^-?[0-9B]/.test(upper.slice(ref.length)))
      continue;
    if (!best || ref.length > best.length) best = ref;
  }
  return best;
}

/** The room number after its building code: INS203 → 203, ENG-201 → 201. */
export const roomNumber = (code: string, ref: string) =>
  code.slice(ref.length).replace(/^-/, "");

/**
 * Font size for a label set inside a w × h box: `most` where it fits, else
 * as large as fits, so a narrow room still shows its number (larger on
 * zoom). Widths are estimated: CJK a full em, the rest (condensed figures)
 * a little over half.
 */
export function labelSize(text: string, w: number, h: number, most: number) {
  let ems = 0;
  for (const char of text) ems += /[\u2e80-\uffff]/.test(char) ? 1 : 0.56;
  return Math.min(most, (w * 0.86) / Math.max(ems, 1), h * 0.6);
}

/** Plan and corners of a room, if it has been placed on one. */
export function placeOf(plans: FloorPlan[], code: string) {
  const upper = code.toUpperCase();
  for (const plan of plans) {
    const room = plan.rooms.find((item) => item.code === upper);
    if (room) return { plan, points: room.points };
  }
  return undefined;
}

export const plansOf = (plans: FloorPlan[], ref: string) =>
  plans
    .filter((plan) => plan.building_codes.includes(ref))
    .sort((a, b) => a.floor - b.floor);

export { floorLabel } from "#lib/floor.ts";

/**
 * How a placed room is drawn against the current search:
 * ok/busy/wait for rooms in the results, nomatch for rooms the filters left
 * out, none for a traced room with no bookable room behind it.
 */
export type RoomLook = "ok" | "busy" | "wait" | "nomatch" | "none";
export function roomLook(
  room: { active: boolean; available?: boolean } | undefined,
  inResults: boolean,
  pendingInWindow: boolean,
): RoomLook {
  if (!room) return "none";
  if (!inResults || !room.active) return "nomatch";
  if (room.available === false) return "busy";
  return pendingInWindow ? "wait" : "ok";
}

export const lookText: Record<RoomLook, string> = {
  ok: "此時段可借",
  busy: "此時段已占用",
  wait: "有審核中的申請",
  nomatch: "不符目前條件",
  none: "非開放借用空間",
};

export type View = { x: number; y: number; w: number; h: number };

/**
 * Keep the view usable: never smaller than minW wide, never wider than the
 * whole map, and its centre always on the map — so a building at the edge
 * can still be brought to the middle of the frame.
 */
export function clampView(view: View, bounds: View, minW: number): View {
  const aspect = view.h / view.w;
  const maxW = Math.max(bounds.w, bounds.h / aspect);
  const w = Math.min(Math.max(view.w, minW), maxW);
  const h = w * aspect;
  const cx = Math.min(
    Math.max(view.x + view.w / 2, bounds.x),
    bounds.x + bounds.w,
  );
  const cy = Math.min(
    Math.max(view.y + view.h / 2, bounds.y),
    bounds.y + bounds.h,
  );
  return { x: cx - w / 2, y: cy - h / 2, w, h };
}

/**
 * Zoom by factor, but only as far as the limits allow: at the limit the view
 * stays exactly where it is, instead of the zoom point dragging it along.
 */
export function zoomWithin(
  view: View,
  bounds: View,
  minW: number,
  factor: number,
  fx: number,
  fy: number,
): View {
  const maxW = Math.max(bounds.w, bounds.h / (view.h / view.w));
  const w = Math.min(Math.max(view.w * factor, minW), maxW);
  if (Math.abs(w - view.w) < 1e-9) return view;
  return zoomView(view, w / view.w, fx, fy);
}

export type Badge = { x: number; y: number; count: number; refs: string[] };
/**
 * Merge count badges that would overlap at the current scale (k map units
 * per pixel): two halves of one building, or neighbours seen from far away.
 */
export function mergeBadges(
  badges: Badge[],
  k: number,
  width = 38,
  height = 24,
): Badge[] {
  const merged: Badge[] = [];
  for (const badge of [...badges].sort((a, b) => a.x - b.x || a.y - b.y)) {
    const near = merged.find(
      (other) =>
        Math.abs(other.x - badge.x) / k < width &&
        Math.abs(other.y - badge.y) / k < height,
    );
    if (!near) {
      merged.push({ ...badge, refs: [...badge.refs] });
      continue;
    }
    const total = near.refs.length + badge.refs.length;
    near.x = (near.x * near.refs.length + badge.x * badge.refs.length) / total;
    near.y = (near.y * near.refs.length + badge.y * badge.refs.length) / total;
    near.count += badge.count;
    near.refs.push(...badge.refs);
  }
  return merged;
}

/** Zoom by factor (<1 = in) keeping the map point under (fx, fy) in place. */
export function zoomView(view: View, factor: number, fx: number, fy: number) {
  const w = view.w * factor;
  const h = view.h * factor;
  return {
    x: view.x + (view.w - w) * fx,
    y: view.y + (view.h - h) * fy,
    w,
    h,
  };
}

/** A view of the given aspect (h/w) showing box with some margin. */
export function fitView(
  box: [number, number, number, number],
  aspect: number,
  margin = 0.15,
): View {
  const [x, y, bw, bh] = box;
  let w = bw * (1 + margin * 2);
  let h = bh * (1 + margin * 2);
  if (h / w > aspect) w = h / aspect;
  else h = w * aspect;
  return { x: x + bw / 2 - w / 2, y: y + bh / 2 - h / 2, w, h };
}

export type Insets = Partial<
  Record<"left" | "right" | "top" | "bottom", number>
>;
/**
 * View showing box whole inside a frameW×frameH px frame, kept clear of the
 * overlays along its edges (insets, px), with margin (share of the box) round it.
 */
export function fitInset(
  box: [number, number, number, number],
  frameW: number,
  frameH: number,
  insets: Insets,
  margin = 0,
): View {
  const { left = 0, right = 0, top = 0, bottom = 0 } = insets;
  const [x, y, bw, bh] = box;
  const freeW = Math.max(1, frameW - left - right);
  const freeH = Math.max(1, frameH - top - bottom);
  const s = Math.max(
    (bw * (1 + margin * 2)) / freeW,
    (bh * (1 + margin * 2)) / freeH,
  );
  return {
    x: x + bw / 2 - (left + freeW / 2) * s,
    y: y + bh / 2 - (top + freeH / 2) * s,
    w: frameW * s,
    h: frameH * s,
  };
}

/** Round scale-bar length (metres) no longer than maxPx at mPerPx. */
export function scaleLength(mPerPx: number, maxPx = 96) {
  const steps = [5, 10, 20, 50, 100, 200, 500, 1000];
  let best = steps[0];
  for (const step of steps) if (step / mPerPx <= maxPx) best = step;
  return { metres: best, px: best / mPerPx };
}

export const centroid = (points: Point[]): Point => [
  points.reduce((sum, p) => sum + p[0], 0) / points.length,
  points.reduce((sum, p) => sum + p[1], 0) / points.length,
];

export const boxOf = (points: Point[]): [number, number, number, number] => {
  const xs = points.map((p) => p[0]);
  const ys = points.map((p) => p[1]);
  const x = Math.min(...xs);
  const y = Math.min(...ys);
  return [x, y, Math.max(...xs) - x, Math.max(...ys) - y];
};
