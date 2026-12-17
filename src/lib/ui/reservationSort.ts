import type { Reservation } from "#lib/types.ts";

export type ReservationSort = "upcoming" | "created" | "date-desc" | "date-asc";

export const RESERVATION_SORTS: { value: ReservationSort; label: string }[] = [
  { value: "upcoming", label: "即將到來優先" },
  { value: "created", label: "最新申請" },
  { value: "date-desc", label: "借用日期（新→舊）" },
  { value: "date-asc", label: "借用日期（舊→新）" },
];

const time = (iso: string) => new Date(iso).getTime();

/**
 * upcoming: not yet ended, soonest first; then the ended ones, latest first.
 * created: newest request first. date-*: by start time.
 */
export function sortReservations(
  list: Reservation[],
  sort: ReservationSort,
  now = Date.now(),
): Reservation[] {
  const copy = [...list];
  switch (sort) {
    case "created":
      return copy.sort((a, b) => time(b.created_at) - time(a.created_at));
    case "date-desc":
      return copy.sort((a, b) => time(b.starts_at) - time(a.starts_at));
    case "date-asc":
      return copy.sort((a, b) => time(a.starts_at) - time(b.starts_at));
    case "upcoming": {
      const ahead = copy.filter((item) => time(item.ends_at) >= now);
      const over = copy.filter((item) => time(item.ends_at) < now);
      ahead.sort((a, b) => time(a.starts_at) - time(b.starts_at));
      over.sort((a, b) => time(b.starts_at) - time(a.starts_at));
      return [...ahead, ...over];
    }
  }
}
