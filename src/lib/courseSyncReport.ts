import { refOfRoom } from "#lib/map/campus.ts";
import {
  OFFICIAL_CODES,
  buildingOptions,
  floorFromNumber,
} from "#lib/ui/buildings.ts";

export type CourseSyncResult = {
  term: string;
  slots: number;
  added: number;
  removed: number;
  unchanged: number;
  unmatched_rooms: number;
  unmatched_codes: { code: string; slots: number }[];
  skipped: number;
  conflicts: number;
};

/** 1152 → 115 學年度第 2 學期 */
export function termLabel(term: string) {
  return `${Number(term.slice(0, 3))} 學年度第 ${term.at(-1)} 學期`;
}

/** A course's room code the room list lacks, as a room to add. */
export type MissingRoom = {
  code: string;
  slots: number;
  /** The building its code reads as, if any. */
  building?: string;
  /** The code after the building's: GH1111 → 111, LIB2F → 2F. */
  number: string;
  floor: number;
  /** The floor was read off the number, not assumed. */
  floorKnown: boolean;
};

type Placed = { code: string; building: string };

/**
 * The codes no room carries, read as rooms: the building from the code's
 * prefix (the room list's own codes, then the campus map's), the floor from
 * the number after it. Codes already in the list are left out, so the list
 * shrinks as rooms are added.
 */
export function missingRooms(
  codes: CourseSyncResult["unmatched_codes"],
  rooms: Placed[],
  campusNames: Record<string, string> = {},
): MissingRoom[] {
  const taken = new Set(rooms.map((room) => room.code.trim().toUpperCase()));
  const byRef = new Map<string, string>();
  for (const option of buildingOptions(rooms))
    if (option.hint && !byRef.has(option.hint))
      byRef.set(option.hint, option.value);
  for (const [ref, name] of Object.entries(campusNames))
    if (!byRef.has(ref)) byRef.set(ref, name);
  const refs = new Set([...OFFICIAL_CODES, ...byRef.keys()]);
  return codes
    .filter((item) => !taken.has(item.code.trim().toUpperCase()))
    .map((item) => {
      const code = item.code.trim().toUpperCase();
      const ref = refOfRoom(code, refs);
      const building = ref ? byRef.get(ref) : undefined;
      const number = ref && building ? code.slice(ref.length) : code;
      const floor = floorOf(number);
      return {
        code,
        slots: item.slots,
        building,
        number,
        floor: floor ?? 1,
        floorKnown: floor !== undefined,
      };
    });
}

/** 813 → 8, B18 → B1, 2F → 2. */
function floorOf(number: string) {
  const named = /^(B?)(\d{1,2})F$/i.exec(number);
  if (named) return (named[1] ? -1 : 1) * Number(named[2]) || undefined;
  return floorFromNumber(number);
}
