import { afterEach, describe, expect, it, vi } from "vitest";
import { holdFor, skeletonTimer } from "./skeleton";

describe("holdFor", () => {
  it("lets a load quicker than the delay through at once", () => {
    expect(holdFor(0)).toBe(0);
    expect(holdFor(199)).toBe(0);
  });

  it("keeps a skeleton that showed up for at least the hold", () => {
    expect(holdFor(200)).toBe(400);
    expect(holdFor(450)).toBe(150);
  });

  it("lets a slow load through once the skeleton had its time", () => {
    expect(holdFor(600)).toBe(0);
    expect(holdFor(3000)).toBe(0);
  });
});

describe("skeletonTimer", () => {
  afterEach(() => vi.useRealTimers());

  it("waits out the hold of a skeleton that showed", async () => {
    vi.useFakeTimers();
    let clock = 0;
    const settle = skeletonTimer(() => clock);
    clock = 300;
    let done = false;
    void settle().then(() => (done = true));
    await vi.advanceTimersByTimeAsync(299);
    expect(done).toBe(false);
    await vi.advanceTimersByTimeAsync(1);
    expect(done).toBe(true);
  });
});
