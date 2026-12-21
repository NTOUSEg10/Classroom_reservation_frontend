import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import {
  OFFICIAL_CODES,
  buildingCode,
  buildingOptions,
  floorFromNumber,
  matches,
  roomCodeFor,
} from "./buildings";

describe("buildingCode", () => {
  it("uses the known NTOU code first", () => {
    expect(buildingCode("資訊工程學系館", ["X-1"])).toBe("INS");
    expect(buildingCode("電資暨綜合教學大樓", [])).toBe("ECG");
  });
  it("falls back to the commonest room-code prefix", () => {
    expect(buildingCode("工學院", ["ENG-201", "eng-305", "LAB-1"])).toBe("ENG");
  });
  it("uses the official code a room code starts with, not its letters", () => {
    expect(buildingCode("電機二館", ["EE2207", "EE2109"])).toBe("EE2");
    expect(roomCodeFor(buildingCode("電機二館", ["EE2207"]), "109")).toBe(
      "EE2109",
    );
  });
  it("knows every official code on the campus map", () => {
    const campus = JSON.parse(
      readFileSync(
        new URL("../../../static/map/campus.json", import.meta.url),
        "utf8",
      ),
    ) as { buildings: { ref: string | null }[] };
    const refs = campus.buildings.flatMap((item) =>
      item.ref ? [item.ref] : [],
    );
    expect([...OFFICIAL_CODES].sort()).toEqual([...new Set(refs)].sort());
  });
  it("gives nothing when rooms carry no prefix", () => {
    expect(buildingCode("新館", ["101", "102"])).toBeUndefined();
  });
});

describe("matches", () => {
  it("matches Chinese name or code, ignoring case", () => {
    expect(matches("工學", "工學院", "ENG")).toBe(true);
    expect(matches("eng", "工學院", "ENG")).toBe(true);
    expect(matches("ins", "工學院", "ENG")).toBe(false);
  });
  it("matches everything for an empty query", () => {
    expect(matches("  ", "工學院")).toBe(true);
  });
});

describe("buildingOptions", () => {
  it("lists each building once, with its code as hint and keyword", () => {
    expect(
      buildingOptions([
        { building: "工學院", code: "ENG-201" },
        { building: "電資暨綜合教學大樓", code: "ECG109" },
        { building: "工學院", code: "ENG-305" },
        { building: "", code: "X1" },
      ]),
    ).toEqual([
      { value: "工學院", label: "工學院", hint: "ENG", keywords: "ENG" },
      {
        value: "電資暨綜合教學大樓",
        label: "電資暨綜合教學大樓",
        hint: "ECG",
        keywords: "ECG",
      },
    ]);
  });
});

describe("roomCodeFor", () => {
  it("puts the building code before the number", () => {
    expect(roomCodeFor("ECG", "109")).toBe("ECG109");
    expect(roomCodeFor("ECG", " b01 ")).toBe("ECGB01");
  });
  it("keeps a number that already starts with the code", () => {
    expect(roomCodeFor("ECG", "ecg109")).toBe("ECG109");
  });
  it("uses the number alone when the building has no code", () => {
    expect(roomCodeFor(undefined, "109")).toBe("109");
    expect(roomCodeFor("ECG", "")).toBe("");
  });
});

describe("floorFromNumber", () => {
  it("reads the floor from the hundreds", () => {
    expect(floorFromNumber("109")).toBe(1);
    expect(floorFromNumber("1203")).toBe(12);
    expect(floorFromNumber("305A")).toBe(3);
  });
  it("reads basements", () => {
    expect(floorFromNumber("B01")).toBe(-1);
    expect(floorFromNumber("b2-03")).toBe(-2);
  });
  it("gives nothing when the number says no floor", () => {
    expect(floorFromNumber("")).toBeUndefined();
    expect(floorFromNumber("12")).toBeUndefined();
    expect(floorFromNumber("A107")).toBeUndefined();
    expect(floorFromNumber("009")).toBeUndefined();
  });
});
