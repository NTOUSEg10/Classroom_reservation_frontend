import { describe, expect, it } from "vitest";
import { tabFrom, tabHref } from "./tabParam";

const ids = ["pending", "records", "users"] as const;
const at = (path: string) => new URL(path, "https://example.test");

describe("tabFrom", () => {
  it("reads a known tab from the address", () => {
    expect(tabFrom(at("/admin?tab=users"), ids, "pending")).toBe("users");
  });
  it("falls back when the tab is missing or unknown", () => {
    expect(tabFrom(at("/admin"), ids, "pending")).toBe("pending");
    expect(tabFrom(at("/admin?tab=maps"), ids, "pending")).toBe("pending");
  });
});

describe("tabHref", () => {
  it("writes the tab and keeps other parameters", () => {
    expect(tabHref(at("/admin?x=1"), "users", "pending")).toBe(
      "/admin?x=1&tab=users",
    );
  });
  it("drops the parameter for the default tab", () => {
    expect(tabHref(at("/admin?tab=users"), "pending", "pending")).toBe(
      "/admin",
    );
  });
});
