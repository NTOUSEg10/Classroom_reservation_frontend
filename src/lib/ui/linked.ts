// A notification opens its booking's detail: ?reservation=<id> on 我的借用
// (one's own booking) or 借用管理 (an admin's notice about another's). The page reads it once and drops it.
export const RESERVATION_PARAM = "reservation";

export const reservationHref = (id: string, admin: boolean) =>
  `${admin ? "/admin" : "/reservations"}?${RESERVATION_PARAM}=${encodeURIComponent(id)}`;

/** Where a notice's 查看借用詳情 goes: 借用管理 only for an admin's notice
 *  about someone else's booking (the server's own_reservation is false);
 *  everything else, admins' own bookings included, opens in 我的借用. */
export const noticeHref = (
  notice: { reservation_id: string; own_reservation?: boolean | null },
  admin: boolean,
) =>
  reservationHref(
    notice.reservation_id,
    admin && notice.own_reservation === false,
  );

type PageUrl = Pick<URL, "href">;

/** The linked id, and the address without it. */
export function linkedReservation(url: PageUrl) {
  const next = new URL(url.href);
  const id = next.searchParams.get(RESERVATION_PARAM);
  next.searchParams.delete(RESERVATION_PARAM);
  return { id, rest: next.pathname + next.search + next.hash };
}
