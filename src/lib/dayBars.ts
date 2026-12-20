// Which day bars the search page may show again without asking: those of
// the last day bar request that came back, for the rooms it answered. A
// room missing from it (switched off then on again, or first seen by the
// room list only) is not covered, so its old or failed bar is never reused.
// An empty day is an answer like any other.
export type KeptBars = { day: string; ids: Set<string> } | null;

export function keptFrom(day: string, found: Record<string, unknown> | null) {
  return found ? { day, ids: new Set(Object.keys(found)) } : null;
}

export function covers(kept: KeptBars, day: string, rooms: { id: string }[]) {
  return (
    !!kept && kept.day === day && rooms.every((room) => kept.ids.has(room.id))
  );
}
