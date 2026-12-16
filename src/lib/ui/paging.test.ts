import { describe, expect, it } from "vitest";
import { fitRows, skeletonRows } from "./paging";

describe("skeletonRows", () => {
  it("draws a full page while the size is unknown", () => {
    expect(skeletonRows(20, 0, 0)).toBe(20);
  });
  it("draws as many rows as the page will hold", () => {
    expect(skeletonRows(20, 25, 0)).toBe(20);
    expect(skeletonRows(20, 25, 20)).toBe(5);
    expect(skeletonRows(10, 3, 0)).toBe(3);
  });
  it("never draws an empty list", () => {
    expect(skeletonRows(20, 25, 40)).toBe(1);
  });
});

describe("skeleton rows for an unknown total", () => {
  it("stop at the window's height", () => {
    expect(skeletonRows(20, 0, 0, 9)).toBe(9);
    expect(skeletonRows(5, 0, 0, 9)).toBe(5);
  });
  it("count by what fits once the total is known", () => {
    expect(skeletonRows(20, 25, 20, 9)).toBe(5);
  });
  it("fill the window with whole rows of each kind", () => {
    expect(fitRows("table", 1000)).toBe(15);
    expect(fitRows("plate", 1000)).toBe(5);
    expect(fitRows("record", 100)).toBe(1);
  });
});
