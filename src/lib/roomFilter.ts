import type { Room } from "./types.ts";

export type RoomFilter = {
  building: string;
  capacity: number | undefined;
  equipment: string[];
};

// The search page asks the API once per time window for every room and
// filters here, so a click on a filter costs no request. Same rules as
// the API's own filter (GET /rooms/availability): a room whose capacity
// the school has not given matches any head count, and every piece of
// equipment asked for must be there.
export function matchesRoom(room: Room, filter: RoomFilter) {
  if (filter.building && room.building !== filter.building) return false;
  if (
    filter.capacity &&
    room.capacity != null &&
    room.capacity < filter.capacity
  )
    return false;
  return filter.equipment.every((item) => room.equipment.includes(item));
}

// The head count carried between search and room page as ?people=: a whole
// number the steppers accept (1–1000), anything else is ignored.
export function parseHeadcount(value: string | null) {
  if (!value || !/^\d+$/.test(value)) return undefined;
  const count = Number(value);
  return count >= 1 && count <= 1000 ? count : undefined;
}
