/**
 * One table column, shared by a real table (colgroup + thead) and its
 * loading skeleton so both lay out to exactly the same widths.
 */
export type Column = { label: string; width: string; num?: boolean };

/** CSS grid track list matching a fixed-layout table's colgroup. */
export const gridTracks = (columns: Column[]) =>
  columns.map((column) => column.width).join(" ");
