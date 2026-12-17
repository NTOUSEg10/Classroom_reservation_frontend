import { describe, expect, it } from "vitest";
import { scriptRuns } from "./text";

describe("scriptRuns", () => {
  it("splits Latin and CJK runs", () => {
    expect(scriptRuns("ROOM SEARCH・查詢教室")).toEqual([
      { text: "ROOM SEARCH", cjk: false },
      { text: "・查詢教室", cjk: true },
    ]);
  });
  it("keeps a single-script label whole", () => {
    expect(scriptRuns("NTOU ROOMS")).toEqual([
      { text: "NTOU ROOMS", cjk: false },
    ]);
    expect(scriptRuns("借用事由")).toEqual([{ text: "借用事由", cjk: true }]);
  });
  it("returns nothing for an empty label", () => {
    expect(scriptRuns("")).toEqual([]);
  });
});
