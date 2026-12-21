// Text cut short with an ellipsis (table cells, lists, menus) shows in full
// in the hover tip. One listener for the whole page, so a new table needs
// nothing; text inside an element with a tooltip of its own keeps that one.
import { hideTip, ownsTip, showTip } from "./tip";

/** What clippedAt needs of an element: enough to fake in a test. */
export type Box = {
  scrollWidth: number;
  clientWidth: number;
  textContent: string | null;
  parentElement: Box | null;
};

// The hovered text sits at most this many levels below what clips it
// (<span class="line"><b>name</b></span>).
const REACH = 3;
const DELAY = 350; // as tooltip(): a moment, like a title

/** The element at or just above `target` whose text is cut with "…". */
export function clippedAt<T extends Box>(
  target: T | null,
  overflowOf: (node: T) => string,
): T | null {
  let node: T | null = target;
  for (let level = 0; node && level <= REACH; level++) {
    if (
      node.scrollWidth > node.clientWidth &&
      overflowOf(node) === "ellipsis" &&
      fullText(node)
    )
      return node;
    node = node.parentElement as T | null;
  }
  return null;
}

/**
 * Whether `node` or an element above it has a tooltip of its own, which
 * may say more than the clipped text (WeekSchedule: course and times).
 */
export function underOwnTip<T extends Box>(
  node: T | null,
  owns: (node: T) => boolean,
) {
  for (let item = node; item; item = item.parentElement as T | null)
    if (owns(item)) return true;
  return false;
}

/** The clipped text as one line. */
export const fullText = (node: Box) =>
  (node.textContent ?? "").replace(/\s+/g, " ").trim();

/** Start listening on `doc`; returns the stop. */
export function clipTips(doc: Document = document) {
  let anchor: HTMLElement | null = null;
  let timer: ReturnType<typeof setTimeout> | undefined;
  const drop = () => {
    clearTimeout(timer);
    if (anchor) hideTip(anchor, "info");
    anchor = null;
  };
  const over = (event: PointerEvent) => {
    if (event.pointerType !== "mouse") return;
    const node = clippedAt(
      event.target instanceof HTMLElement ? event.target : null,
      (item) => getComputedStyle(item).textOverflow,
    );
    if (node === anchor) return;
    drop();
    if (!node || underOwnTip(node, ownsTip)) return;
    anchor = node;
    timer = setTimeout(() => {
      if (anchor === node) showTip(node, fullText(node), "info");
    }, DELAY);
  };
  const out = (event: PointerEvent) => {
    if (!event.relatedTarget) drop(); // left the window
  };
  doc.addEventListener("pointerover", over);
  doc.addEventListener("pointerout", out);
  doc.addEventListener("pointerdown", drop, true);
  doc.addEventListener("scroll", drop, true);
  return () => {
    drop();
    doc.removeEventListener("pointerover", over);
    doc.removeEventListener("pointerout", out);
    doc.removeEventListener("pointerdown", drop, true);
    doc.removeEventListener("scroll", drop, true);
  };
}
