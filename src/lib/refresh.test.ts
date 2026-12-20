import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  autoRefresh,
  diffById,
  diffCount,
  pageChanges,
  splitFresh,
  same,
  staysInPlace,
} from "./refresh";

function fakeDoc() {
  const listeners = new Set<() => void>();
  return {
    hidden: false,
    addEventListener: (_: string, fn: () => void) => listeners.add(fn),
    removeEventListener: (_: string, fn: () => void) => listeners.delete(fn),
    show() {
      this.hidden = false;
      listeners.forEach((fn) => fn());
    },
    listeners,
  };
}

describe("autoRefresh", () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  it("runs once a round while visible and stops cleanly", async () => {
    const doc = fakeDoc();
    const run = vi.fn();
    const stop = autoRefresh(run, {
      interval: 30_000,
      paused: () => false,
      doc,
    });
    await vi.advanceTimersByTimeAsync(29_999);
    expect(run).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(1);
    expect(run).toHaveBeenCalledOnce();
    await vi.advanceTimersByTimeAsync(30_000);
    expect(run).toHaveBeenCalledTimes(2);
    stop();
    await vi.advanceTimersByTimeAsync(90_000);
    expect(run).toHaveBeenCalledTimes(2);
    expect(doc.listeners.size).toBe(0);
    expect(vi.getTimerCount()).toBe(0);
  });

  it("skips hidden tabs and catches up when the tab comes back", async () => {
    const doc = fakeDoc();
    const run = vi.fn();
    autoRefresh(run, { interval: 30_000, paused: () => false, doc });
    doc.hidden = true;
    await vi.advanceTimersByTimeAsync(60_000);
    expect(run).not.toHaveBeenCalled();
    doc.show();
    await vi.advanceTimersByTimeAsync(0);
    expect(run).toHaveBeenCalledOnce();
  });

  it("does not run again on a quick tab switch", async () => {
    const doc = fakeDoc();
    const run = vi.fn();
    autoRefresh(run, { interval: 30_000, paused: () => false, doc });
    await vi.advanceTimersByTimeAsync(5_000);
    doc.hidden = true;
    doc.show();
    await vi.advanceTimersByTimeAsync(0);
    expect(run).not.toHaveBeenCalled();
  });

  it("waits while the user is busy, then runs once", async () => {
    const doc = fakeDoc();
    const run = vi.fn();
    let busy = true;
    autoRefresh(run, { interval: 30_000, paused: () => busy, doc });
    await vi.advanceTimersByTimeAsync(45_000);
    expect(run).not.toHaveBeenCalled();
    busy = false;
    await vi.advanceTimersByTimeAsync(1_000);
    expect(run).toHaveBeenCalledOnce();
    // Busy again at the next round: still caught up afterwards.
    busy = true;
    await vi.advanceTimersByTimeAsync(40_000);
    expect(run).toHaveBeenCalledOnce();
    busy = false;
    await vi.advanceTimersByTimeAsync(1_000);
    expect(run).toHaveBeenCalledTimes(2);
  });

  it("swallows a failed round", async () => {
    const run = vi.fn().mockRejectedValue(new Error("offline"));
    autoRefresh(run, { interval: 1_000, paused: () => false, doc: fakeDoc() });
    await vi.advanceTimersByTimeAsync(2_000);
    expect(run).toHaveBeenCalledTimes(2);
  });
});

describe("pageChanges", () => {
  it("counts one new row on a full page once", () => {
    // New request on top, the last one pushed to page 2; total 20 -> 21.
    expect(pageChanges({ added: 1, removed: 1, changed: 0 }, 20, 21)).toBe(1);
  });
  it("counts one row gone once when page 2 fills the gap", () => {
    expect(pageChanges({ added: 1, removed: 1, changed: 0 }, 21, 20)).toBe(1);
  });
  it("counts a new row and a gone row as two when the total holds", () => {
    expect(pageChanges({ added: 1, removed: 1, changed: 0 }, 20, 20)).toBe(2);
  });
  it("keeps changes in place", () => {
    expect(pageChanges({ added: 1, removed: 0, changed: 1 }, 3, 4)).toBe(2);
  });
});

describe("diffById", () => {
  const a = { id: "a", status: "pending" };
  const b = { id: "b", status: "pending" };

  it("applies in place when only fields change", () => {
    const diff = diffById([a, b], [{ ...a, status: "approved" }, b]);
    expect(diff).toEqual({ added: 0, removed: 0, changed: 1 });
    expect(staysInPlace(diff)).toBe(true);
  });

  it("holds back rows coming or going", () => {
    const diff = diffById([a, b], [b, { id: "c", status: "pending" }]);
    expect(diff).toEqual({ added: 1, removed: 1, changed: 0 });
    expect(staysInPlace(diff)).toBe(false);
    expect(diffCount(diff)).toBe(2);
  });

  it("finds nothing in an identical list", () => {
    expect(diffCount(diffById([a, b], [{ ...a }, { ...b }]))).toBe(0);
    expect(same([a], [{ ...a }])).toBe(true);
  });
});

describe("splitFresh", () => {
  const a = { id: "a", status: "pending" };
  const b = { id: "b", status: "pending" };
  const c = { id: "c", status: "pending" };

  it("updates the rows on screen even when others come and go", () => {
    const split = splitFresh([a, b], [{ ...b, status: "approved" }, c]);
    expect(split.rows).toEqual([a, { ...b, status: "approved" }]);
    expect(split.added).toEqual([c]);
    expect(split.removed).toEqual([a]);
  });

  it("keeps the order on screen", () => {
    expect(splitFresh([a, b], [b, a]).rows.map((row) => row.id)).toEqual([
      "a",
      "b",
    ]);
  });
});
