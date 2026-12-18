export type ReservationRoomFilters = { building: string; roomQuery: string };

const storageKey = "admin-reservation-room-filters";

export function savedReservationRoomFilters(): ReservationRoomFilters {
  try {
    const saved = JSON.parse(localStorage.getItem(storageKey) ?? "{}");
    return {
      building: typeof saved.building === "string" ? saved.building : "",
      roomQuery: typeof saved.roomQuery === "string" ? saved.roomQuery : "",
    };
  } catch {
    return { building: "", roomQuery: "" };
  }
}

export function saveReservationRoomFilters(filters: ReservationRoomFilters) {
  try {
    localStorage.setItem(storageKey, JSON.stringify(filters));
  } catch {
    // The applied filters still work if storage is unavailable.
  }
}

export function addReservationRoomFilters(
  params: URLSearchParams,
  filters: ReservationRoomFilters,
) {
  if (filters.building) params.set("building", filters.building);
  if (filters.roomQuery) params.set("room_q", filters.roomQuery);
  return params;
}
