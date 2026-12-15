// 30-minute slot grid for 08:00–22:00 (Asia/Taipei), used by SlotPicker.
export const DAY_START = 8 * 60;
export const DAY_END = 22 * 60;
export const SLOT_MINUTES = 30;
export const CELL_COUNT = (DAY_END - DAY_START) / SLOT_MINUTES; // 28
export const MIN_CELLS = 1; // 30 minutes
export const MAX_CELLS = (8 * 60) / SLOT_MINUTES; // 8 hours = 16 cells

export type Selection = { start: number; end: number } | null;
export type PickState = { selection: Selection; awaitingEnd: boolean };

export const emptyPick: PickState = { selection: null, awaitingEnd: false };

export const cellTime = (index: number) => {
  const minutes = DAY_START + index * SLOT_MINUTES;
  const hh = String(Math.floor(minutes / 60)).padStart(2, "0");
  const mm = String(minutes % 60).padStart(2, "0");
  return `${hh}:${mm}`;
};

/** First click chooses the start (30 minutes); a later click extends to that cell. */
export function pickCell(state: PickState, index: number): PickState {
  const { selection, awaitingEnd } = state;
  if (!selection || !awaitingEnd || index < selection.start)
    return { selection: { start: index, end: index + 1 }, awaitingEnd: true };
  return {
    selection: { start: selection.start, end: index + 1 },
    awaitingEnd: false,
  };
}

/** Sets the length from the current start, clamped to the end of the day. */
export function setLength(state: PickState, cells: number): PickState {
  if (!state.selection) return state;
  const end = Math.min(CELL_COUNT, state.selection.start + cells);
  return {
    selection: { start: state.selection.start, end },
    awaitingEnd: false,
  };
}

export const selectionCells = (selection: Selection) => {
  const cells: number[] = [];
  if (!selection) return cells;
  for (let i = selection.start; i < selection.end; i++) cells.push(i);
  return cells;
};

export const lengthLabel = (cells: number) => {
  const hours = Math.floor(cells / 2);
  const half = cells % 2 === 1;
  if (!hours) return "30 分鐘";
  return half ? `${hours} 小時 30 分鐘` : `${hours} 小時`;
};

export type SlotCheck = {
  empty: boolean;
  conflict: boolean;
  tooLong: boolean;
  pendingOverlap: boolean;
  valid: boolean;
};

export function checkSelection(
  selection: Selection,
  busy: Iterable<number>,
  pending: Iterable<number>,
): SlotCheck {
  const cells = selectionCells(selection);
  const busySet = new Set(busy);
  const pendingSet = new Set(pending);
  const empty = cells.length === 0;
  const conflict = cells.some((cell) => busySet.has(cell));
  const tooLong = cells.length > MAX_CELLS;
  const pendingOverlap =
    !conflict && cells.some((cell) => pendingSet.has(cell));
  return {
    empty,
    conflict,
    tooLong,
    pendingOverlap,
    valid: !empty && !conflict && !tooLong,
  };
}

/** "HH:MM" → minutes after midnight. */
export const minutesOf = (time: string) => {
  const [hh, mm] = time.split(":").map(Number);
  return hh * 60 + mm;
};

/** Cells overlapped by the half-open interval [from, to) given in minutes. */
export function cellsBetween(from: number, to: number) {
  const cells: number[] = [];
  for (let i = 0; i < CELL_COUNT; i++) {
    const cellStart = DAY_START + i * SLOT_MINUTES;
    const cellEnd = cellStart + SLOT_MINUTES;
    if (cellStart < to && from < cellEnd) cells.push(i);
  }
  return cells;
}

export const selectionTimes = (selection: Selection) =>
  selection
    ? { start: cellTime(selection.start), end: cellTime(selection.end) }
    : null;
