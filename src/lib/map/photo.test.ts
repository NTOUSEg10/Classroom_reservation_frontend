import { describe, expect, it } from "vitest";
import { PHOTO_EDGE, PHOTO_LIMIT, fitWithin, needsShrink } from "./photo";

describe("fitWithin", () => {
  it("shrinks a phone photo so its long edge is PHOTO_EDGE", () => {
    expect(fitWithin(4032, 3024)).toEqual({ width: 2560, height: 1920 });
    expect(fitWithin(3024, 4032)).toEqual({ width: 1920, height: 2560 });
  });

  it("never enlarges a small photo", () => {
    expect(fitWithin(2212, 1659)).toEqual({ width: 2212, height: 1659 });
  });
});

describe("needsShrink", () => {
  it("sends a small JPEG, PNG or WebP as it is", () => {
    expect(needsShrink("image/jpeg", 1_000_000, 2212, 1659)).toBe(false);
    expect(needsShrink("image/webp", PHOTO_LIMIT, PHOTO_EDGE, 100)).toBe(false);
  });

  it("re-encodes photos too big in pixels or bytes, or of other types", () => {
    expect(needsShrink("image/jpeg", 1_000_000, 4032, 3024)).toBe(true);
    expect(needsShrink("image/png", PHOTO_LIMIT + 1, 2000, 1500)).toBe(true);
    expect(needsShrink("image/heic", 1_000_000, 2000, 1500)).toBe(true);
  });
});
