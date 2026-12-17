import { describe, expect, it } from "vitest";
import { linkedReservation, noticeHref, reservationHref } from "./linked";

describe("links to one booking", () => {
  it("goes to 借用管理 for admins and 我的借用 otherwise", () => {
    expect(reservationHref("r1", true)).toBe("/admin?reservation=r1");
    expect(reservationHref("r1", false)).toBe("/reservations?reservation=r1");
  });
  it("sends admins to 借用管理 only for others' bookings", () => {
    const others = { reservation_id: "r1", own_reservation: false };
    const own = { reservation_id: "r1", own_reservation: true };
    expect(noticeHref(others, true)).toBe("/admin?reservation=r1");
    // An admin's own booking opens in 我的借用.
    expect(noticeHref(own, true)).toBe("/reservations?reservation=r1");
    expect(noticeHref(own, false)).toBe("/reservations?reservation=r1");
    // Unknown (an older server): the reader's own page, never 借用管理.
    expect(noticeHref({ reservation_id: "r1" }, true)).toBe(
      "/reservations?reservation=r1",
    );
  });
  it("reads the id once and keeps the rest of the address", () => {
    const url = new URL("http://x/admin?tab=keys&reservation=r1#top");
    expect(linkedReservation(url)).toEqual({
      id: "r1",
      rest: "/admin?tab=keys#top",
    });
    expect(linkedReservation(new URL("http://x/admin")).id).toBeNull();
  });
});
