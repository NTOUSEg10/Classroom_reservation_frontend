import { describe, expect, it } from "vitest";
import { buildingCode, matches } from "./buildings";

describe("buildingCode", () => {
  it("uses the known NTOU code first", () => {
    expect(buildingCode("資訊工程學系館", ["X-1"])).toBe("INS");
    expect(buildingCode("電資暨綜合教學大樓", [])).toBe("ECG");
  });
  it("falls back to the commonest room-code prefix", () => {
    expect(buildingCode("工學院", ["ENG-201", "eng-305", "LAB-1"])).toBe("ENG");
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
