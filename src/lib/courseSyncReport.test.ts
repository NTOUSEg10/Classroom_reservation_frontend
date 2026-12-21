import { describe, expect, it } from "vitest";
import { missingRooms, termLabel } from "./courseSyncReport";

const rooms = [
  { code: "GH1101", building: "綜合一館" },
  { code: "GH1102", building: "綜合一館" },
  { code: "ECG301", building: "電資暨綜合教學大樓" },
  { code: "INS201", building: "資訊工程學系館" },
  { code: "SPF101", building: "延平技術大樓" },
];
const codes = (...items: string[]) =>
  items.map((code, index) => ({ code, slots: index + 1 }));

describe("termLabel", () => {
  it("reads the term code", () => {
    expect(termLabel("1152")).toBe("115 學年度第 2 學期");
  });
});

describe("missingRooms", () => {
  it("reads the building and floor off the code", () => {
    expect(missingRooms(codes("GH1111", "ECG813"), rooms)).toEqual([
      {
        code: "GH1111",
        slots: 1,
        building: "綜合一館",
        number: "111",
        floor: 1,
        floorKnown: true,
      },
      {
        code: "ECG813",
        slots: 2,
        building: "電資暨綜合教學大樓",
        number: "813",
        floor: 8,
        floorKnown: true,
      },
    ]);
  });

  it("reads basements and floors written out", () => {
    const [basement, written] = missingRooms(codes("INSB18", "INS2F"), rooms);
    expect(basement).toMatchObject({ number: "B18", floor: -1 });
    expect(written).toMatchObject({ number: "2F", floor: 2 });
  });

  it("knows a building by the room list's own codes", () => {
    expect(missingRooms(codes("SPF007"), rooms)[0]).toMatchObject({
      building: "延平技術大樓",
      number: "007",
      floor: 1,
      floorKnown: false,
    });
  });

  it("falls back on the campus map's name", () => {
    expect(
      missingRooms(codes("NAV703"), rooms, { NAV: "商船大樓" })[0],
    ).toMatchObject({ building: "商船大樓", number: "703", floor: 7 });
  });

  it("leaves the building open when the code names none", () => {
    expect(missingRooms(codes("104B", "TEC207"), rooms)).toMatchObject([
      { code: "104B", building: undefined, number: "104B", floor: 1 },
      { code: "TEC207", building: undefined, number: "TEC207" },
    ]);
  });

  it("drops codes the list now has", () => {
    expect(
      missingRooms(codes("GH1111", "gh1102"), rooms).map((room) => room.code),
    ).toEqual(["GH1111"]);
  });
});
