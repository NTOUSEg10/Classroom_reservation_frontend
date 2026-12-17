// A notification opens its booking's detail: ?reservation=<id> on 我的借用
// (borrowers) or 借用管理 (admins). The page reads it once and drops it.
export const RESERVATION_PARAM = "reservation";

export const reservationHref = (id: string, admin: boolean) =>
  `${admin ? "/admin" : "/reservations"}?${RESERVATION_PARAM}=${encodeURIComponent(id)}`;

type PageUrl = Pick<URL, "href">;

/** The linked id, and the address without it. */
export function linkedReservation(url: PageUrl) {
  const next = new URL(url.href);
  const id = next.searchParams.get(RESERVATION_PARAM);
  next.searchParams.delete(RESERVATION_PARAM);
  return { id, rest: next.pathname + next.search + next.hash };
}
