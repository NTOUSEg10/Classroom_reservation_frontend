import { describe, expect, it } from "vitest";
import { matchesRoom, parseHeadcount, type RoomFilter } from "./roomFilter";
import type { Room } from "./types";

const room = (overrides: Partial<Room> = {}): Room => ({
  id: "r1",
  code: "INS203",
  name: "資工系館 203",
  building: "資工系館",
  floor: 2,
  capacity: 60,
  equipment: ["投影機", "白板"],
  location_text: "",
  location_verified: false,
  active: true,
  ...overrides,
});
const none: RoomFilter = { building: "", capacity: undefined, equipment: [] };

describe("matchesRoom", () => {
  it("lets every room through with no filter", () => {
    expect(matchesRoom(room(), none)).toBe(true);
  });

  it("keeps only the chosen building", () => {
    expect(matchesRoom(room(), { ...none, building: "資工系館" })).toBe(true);
    expect(matchesRoom(room(), { ...none, building: "電機一館" })).toBe(false);
  });

  it("keeps rooms seating at least the head count", () => {
    expect(matchesRoom(room(), { ...none, capacity: 60 })).toBe(true);
    expect(matchesRoom(room(), { ...none, capacity: 61 })).toBe(false);
  });

  it("lets a room with no capacity given match any head count", () => {
    expect(
      matchesRoom(room({ capacity: null }), { ...none, capacity: 500 }),
    ).toBe(true);
  });

  it("needs every piece of equipment asked for", () => {
    expect(matchesRoom(room(), { ...none, equipment: ["投影機"] })).toBe(true);
    expect(
      matchesRoom(room(), { ...none, equipment: ["投影機", "白板"] }),
    ).toBe(true);
    expect(
      matchesRoom(room(), { ...none, equipment: ["投影機", "麥克風"] }),
    ).toBe(false);
  });

  it("needs all filters at once", () => {
    const filter = { building: "資工系館", capacity: 30, equipment: ["白板"] };
    expect(matchesRoom(room(), filter)).toBe(true);
    expect(matchesRoom(room({ building: "電機一館" }), filter)).toBe(false);
  });
});

describe("parseHeadcount", () => {
  it("reads a whole number from 1 to 1000", () => {
    expect(parseHeadcount("1")).toBe(1);
    expect(parseHeadcount("45")).toBe(45);
    expect(parseHeadcount("1000")).toBe(1000);
  });

  it("ignores anything else", () => {
    for (const value of [null, "", "0", "1001", "-3", "2.5", "abc", "12a"])
      expect(parseHeadcount(value)).toBeUndefined();
  });
});
