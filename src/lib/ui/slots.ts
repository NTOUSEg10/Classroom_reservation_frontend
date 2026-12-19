// Day model for 08:00–22:00 (Asia/Taipei) in plain minutes after midnight.
// Class periods start at x:05–x:20 (see periods.ts), so nothing snaps to half
// hours: windows are picked in 5-minute steps, bookings drawn at true minutes.
export const DAY_START = 8 * 60;
export const DAY_END = 22 * 60;
export const STEP = 5;
export const MIN_LENGTH = 30;
export const MAX_LENGTH = 8 * 60;

/** Public timetable occupancy for one day. */
export type Span = {
  from: number;
  to: number;
  kind: "busy" | "pending" | "course" | "closure";
};
/** The user's chosen window, half-open [start, end). */
export type Window = { start: number; end: number };
export type SegmentKind = "past" | Span["kind"] | "free";
export type Segment = { from: number; to: number; kind: SegmentKind };

/** "HH:MM" → minutes after midnight. */
export const minutesOf = (time: string) => {
  const [hh, mm] = time.split(":").map(Number);
  return hh * 60 + mm;
};

/** Minutes after midnight → "HH:MM" (a live clock's fraction is rounded). */
export const clockOf = (minutes: number) => {
  const whole = Math.round(minutes);
  return `${String(Math.floor(whole / 60)).padStart(2, "0")}:${String(whole % 60).padStart(2, "0")}`;
};

export const lengthLabel = (minutes: number) => {
  const hours = Math.floor(minutes / 60);
  const rest = minutes % 60;
  if (!hours) return `${rest} 分鐘`;
  return rest ? `${hours} 小時 ${rest} 分鐘` : `${hours} 小時`;
};

/** A window of `minutes` from `start`, clipped to closing time. */
export const withLength = (start: number, minutes: number): Window => ({
  start,
  end: Math.min(DAY_END, start + minutes),
});

const overlaps = (a: { from: number; to: number }, b: Window) =>
  a.from < b.end && b.start < a.to;

export type WindowCheck = {
  empty: boolean;
  past: boolean;
  tooShort: boolean;
  tooLong: boolean;
  conflict: boolean;
  courseOverlap: boolean;
  closureOverlap: boolean;
  pendingOverlap: boolean;
  valid: boolean;
};

/** Checks a window against bookings and, for today, the minute it is now. */
export function checkWindow(
  window: Window | null,
  spans: Span[],
  pastUntil = 0,
): WindowCheck {
  if (!window)
    return {
      empty: true,
      past: false,
      tooShort: false,
      tooLong: false,
      conflict: false,
      courseOverlap: false,
      closureOverlap: false,
      pendingOverlap: false,
      valid: false,
    };
  const length = window.end - window.start;
  const past = window.start < pastUntil;
  const tooShort = length < MIN_LENGTH;
  const tooLong = length > MAX_LENGTH;
  const conflict = spans.some(
    (span) => span.kind === "busy" && overlaps(span, window),
  );
  const courseOverlap = spans.some(
    (span) => span.kind === "course" && overlaps(span, window),
  );
  const closureOverlap = spans.some(
    (span) => span.kind === "closure" && overlaps(span, window),
  );
  const pendingOverlap =
    !conflict &&
    spans.some((span) => span.kind === "pending" && overlaps(span, window));
  return {
    empty: false,
    past,
    tooShort,
    tooLong,
    conflict,
    courseOverlap,
    closureOverlap,
    pendingOverlap,
    valid: !past && !tooShort && !tooLong && !courseOverlap && !closureOverlap,
  };
}

/**
 * Splits the day into consecutive segments at true minutes, for drawing and
 * for telling what lies under the pointer. Past and courses take precedence.
 */
export function segments(spans: Span[], pastUntil = 0): Segment[] {
  const clamp = (value: number) =>
    Math.max(DAY_START, Math.min(DAY_END, value));
  const cuts = new Set([DAY_START, DAY_END, clamp(pastUntil)]);
  for (const span of spans) {
    cuts.add(clamp(span.from));
    cuts.add(clamp(span.to));
  }
  const points = [...cuts].sort((a, b) => a - b);
  const parts: Segment[] = [];
  for (let i = 0; i < points.length - 1; i++) {
    const from = points[i];
    const to = points[i + 1];
    if (to <= from) continue;
    const covering = spans.filter((span) => span.from < to && from < span.to);
    const kind: SegmentKind =
      to <= pastUntil
        ? "past"
        : ((["closure", "course", "busy", "pending"] as const).find((kind) =>
            covering.some((span) => span.kind === kind),
          ) ?? "free");
    const last = parts.at(-1);
    if (last && last.kind === kind && last.to === from) last.to = to;
    else parts.push({ from, to, kind });
  }
  return parts;
}

/** Clip the day's visible bookings to the selected window. */
export function occupiedWithin(
  parts: Segment[],
  window: Window | null,
): Segment[] {
  if (!window) return [];
  return parts
    .filter((part) => part.kind !== "free" && part.kind !== "past")
    .map((part) => ({
      kind: part.kind,
      from: Math.max(part.from, window.start),
      to: Math.min(part.to, window.end),
    }))
    .filter((part) => part.to > part.from);
}
