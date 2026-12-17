import { describe, expect, it } from "vitest";
import { linkedReservation, reservationHref } from "./linked";

describe("links to one booking", () => {
  it("goes to 借用管理 for admins and 我的借用 otherwise", () => {
    expect(reservationHref("r1", true)).toBe("/admin?reservation=r1");
    expect(reservationHref("r1", false)).toBe("/reservations?reservation=r1");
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
