import { describe, expect, it } from "vitest";
import { floorLabel } from "./floor";

describe("floorLabel", () => {
  it("writes basements as B1F, others as 2F", () => {
    expect(floorLabel(-1)).toBe("B1F");
    expect(floorLabel(-2)).toBe("B2F");
    expect(floorLabel(1)).toBe("1F");
    expect(floorLabel(10)).toBe("10F");
  });
});

describe("floorLabel from text", () => {
  it("reads floors stored as text the same way", () => {
    expect(floorLabel("-1")).toBe("B1F");
    expect(floorLabel("3")).toBe("3F");
  });
});
