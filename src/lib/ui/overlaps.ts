import type { Reservation } from "#lib/types.ts";

/** Ids of reservations that overlap another listed one in the same room. */
export function overlappingIds(records: Reservation[]) {
  const ids = new Set<string>();
  for (let i = 0; i < records.length; i++)
    for (let j = i + 1; j < records.length; j++) {
      const a = records[i];
      const b = records[j];
      if (
        a.room_id === b.room_id &&
        new Date(a.starts_at) < new Date(b.ends_at) &&
        new Date(b.starts_at) < new Date(a.ends_at)
      ) {
        ids.add(a.id);
        ids.add(b.id);
      }
    }
  return ids;
}
