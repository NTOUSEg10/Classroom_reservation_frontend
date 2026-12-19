import { expect, it } from "vitest";
import { dialogMenuWidth } from "./menu";

it("expands a narrow dialog trigger to the requested menu width", () => {
  expect(dialogMenuWidth(145, 260, 390)).toBe(260);
  expect(dialogMenuWidth(320, 260, 390)).toBe(320);
});

it("keeps the menu inside the viewport, including after zoom", () => {
  expect(dialogMenuWidth(145, 260, 250)).toBe(234);
  expect(dialogMenuWidth(340, 260, 320)).toBe(304);
});
