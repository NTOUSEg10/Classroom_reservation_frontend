import { describe, expect, it } from "vitest";
import { clippedAt, fullText, underOwnTip, type Box } from "./clipTip";

type Node = Box & { overflow: string; parentElement: Node | null };
const node = (
  parent: Node | null,
  {
    scroll = 100,
    client = 100,
    overflow = "clip",
    text = "電資暨綜合教學大樓",
  } = {},
): Node => ({
  scrollWidth: scroll,
  clientWidth: client,
  textContent: text,
  overflow,
  parentElement: parent,
});
const overflowOf = (item: Node) => item.overflow;

describe("clippedAt", () => {
  it("finds the cell that cuts the hovered text short", () => {
    const cell = node(null, { scroll: 180, client: 120, overflow: "ellipsis" });
    const bold = node(cell);
    expect(clippedAt(bold, overflowOf)).toBe(cell);
  });

  it("leaves text that fits, or is hidden without an ellipsis", () => {
    const fits = node(null, { overflow: "ellipsis" });
    const hidden = node(null, { scroll: 180, client: 120 });
    expect(clippedAt(node(fits), overflowOf)).toBeNull();
    expect(clippedAt(node(hidden), overflowOf)).toBeNull();
  });

  it("looks only a few levels up", () => {
    let inner = node(null, { scroll: 180, client: 120, overflow: "ellipsis" });
    for (let level = 0; level < 4; level++) inner = node(inner);
    expect(clippedAt(inner, overflowOf)).toBeNull();
  });

  it("skips a clipped element with no text", () => {
    const empty = node(null, {
      scroll: 180,
      client: 120,
      overflow: "ellipsis",
      text: "  ",
    });
    expect(clippedAt(empty, overflowOf)).toBeNull();
  });
});

describe("underOwnTip", () => {
  // WeekSchedule: the block's tooltip holds the course and its times;
  // the clipped course name inside must not replace it with the name alone.
  it("sees a tooltip on the clipped element or any element above it", () => {
    const block = node(null);
    const row = node(block);
    const name = node(row, { scroll: 180, client: 120, overflow: "ellipsis" });
    const owners = new Set<Box>([block]);
    expect(underOwnTip(name, (item) => owners.has(item))).toBe(true);
    expect(underOwnTip(block, (item) => owners.has(item))).toBe(true);
  });

  it("is false when nothing on the way up has a tooltip", () => {
    const cell = node(node(null), { scroll: 180, client: 120 });
    expect(underOwnTip(cell, () => false)).toBe(false);
  });
});

describe("fullText", () => {
  it("reads the text as one line", () => {
    expect(fullText(node(null, { text: " 借用\n  說明 " }))).toBe("借用 說明");
  });
});
