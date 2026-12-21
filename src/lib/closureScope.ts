import type { Room, RoomClosure } from "#lib/types.ts";

type ScopeRoom = Pick<Room, "id" | "building">;

/**
 * What a closure batch covered, in words: the whole campus, a building, or
 * "n 間教室" with the rooms listed for a tip. Batches keep the scope they
 * were set with; older ones without it are read off their rooms: one that
 * takes in every open room as the whole campus, one that takes in all of
 * one building's open rooms as that building.
 */
export function closureScope(
  batch: Pick<RoomClosure, "rooms" | "scope" | "scope_building">,
  activeRooms: ScopeRoom[],
): { label: string; rooms?: string } {
  if (batch.scope === "all") return { label: "全校教室" };
  if (batch.scope === "building" && batch.scope_building)
    return { label: batch.scope_building };
  if (batch.scope === "rooms") return roomList(batch);
  const ids = new Set(batch.rooms.map((room) => room.id));
  const covers = (list: ScopeRoom[]) =>
    list.length > 0 && list.every((room) => ids.has(room.id));
  const buildings = new Set(batch.rooms.map((room) => room.building));
  if (buildings.size > 1 && covers(activeRooms)) return { label: "全校教室" };
  if (buildings.size === 1) {
    const [only] = buildings;
    const inBuilding = activeRooms.filter((room) => room.building === only);
    if (inBuilding.length > 1 && covers(inBuilding)) return { label: only };
  }
  return roomList(batch);
}

function roomList(batch: Pick<RoomClosure, "rooms">) {
  const SHOWN = 15;
  const names = batch.rooms.map((room) => `${room.code}・${room.name}`);
  return {
    label: `${batch.rooms.length} 間教室`,
    rooms:
      names.slice(0, SHOWN).join("\n") +
      (names.length > SHOWN ? `\n…等 ${names.length} 間` : ""),
  };
}
