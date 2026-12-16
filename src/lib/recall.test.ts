import { beforeEach, describe, expect, it } from "vitest";
import { forget, recall, remember } from "./recall";

describe("recall", () => {
  beforeEach(forget);

  it("gives back the last answer for the same user and key", () => {
    remember("a", "list", [1]);
    remember("a", "list", [1, 2]);
    expect(recall("a", "list")).toEqual([1, 2]);
    expect(recall("a", "other")).toBeUndefined();
  });

  it("never gives one user's answers to another", () => {
    remember("a", "list", [1]);
    expect(recall("b", "list")).toBeUndefined();
    expect(recall(undefined, "list")).toBeUndefined();
  });

  it("drops the previous user's answers when another user's arrive", () => {
    remember("a", "list", [1]);
    remember("b", "other", [2]);
    expect(recall("a", "list")).toBeUndefined();
    expect(recall("b", "list")).toBeUndefined();
  });

  it("keeps nothing without a signed-in user, and forgets on sign-out", () => {
    remember(undefined, "list", [1]);
    expect(recall(undefined, "list")).toBeUndefined();
    remember("a", "list", [1]);
    forget();
    expect(recall("a", "list")).toBeUndefined();
  });
});
