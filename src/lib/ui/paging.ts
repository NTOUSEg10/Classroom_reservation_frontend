import { tick } from "svelte";

// Page sizes kept per list on this device, and slicing for lists that are
// loaded whole and paged in the browser.
export const PAGE_SIZES = [10, 20, 50];

export function savedSize(key: string, sizes: number[], fallback: number) {
  if (typeof localStorage === "undefined") return fallback;
  const saved = Number(localStorage.getItem(key));
  return sizes.includes(saved) ? saved : fallback;
}

export function saveSize(key: string, size: number) {
  try {
    localStorage.setItem(key, String(size));
  } catch {
    // Private mode: the size just isn't remembered.
  }
}

/** Keep an offset on a real page once the list has shrunk. */
export function clampOffset(offset: number, limit: number, total: number) {
  if (offset < total) return offset - (offset % limit);
  return Math.max(0, Math.floor((total - 1) / limit) * limit);
}

/**
 * Rows a loading list draws: as many as the page will hold, so the pager
 * under it already sits where it ends up. Unknown total (first load, new
 * tab): a full page, but no more than fit the window (`fit`): rows past
 * it are never seen and would only shrink away if the list is short.
 */
export function skeletonRows(
  limit: number,
  total: number,
  offset: number,
  fit = Infinity,
) {
  if (total <= 0) return Math.min(limit, fit);
  return Math.max(1, Math.min(limit, total - offset));
}

// One skeleton row plus the gap to the next, in px, as drawn by LoadingShape.
const PITCH = { table: 69, record: 126, notice: 108, plate: 213 };

/** How many rows of a kind it takes to fill the window's height. */
export function fitRows(kind: keyof typeof PITCH, height = innerHeight) {
  return Math.max(1, Math.ceil(height / PITCH[kind]));
}

/**
 * Before a page turn, bring the list's top back into view if it left it.
 * Resolves once the scroll has ended, so the caller swaps the rows after:
 * a list that shrinks mid-scroll would make the page jump.
 */
function revealTop(element: Element | null): Promise<void> {
  // Under the sticky header counts as out of view (scroll-padding-top).
  const covered =
    parseFloat(getComputedStyle(document.documentElement).scrollPaddingTop) ||
    0;
  if (!element || element.getBoundingClientRect().top >= covered)
    return Promise.resolve();
  element.scrollIntoView({ block: "start", behavior: glide() });
  return scrolled();
}

export const glide = (): ScrollBehavior =>
  matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth";

// Once a scroll just started is over (the window's or a box's, such as a
// dialog's: element scrollend does not bubble, so it is caught on the way).
export function scrolled(): Promise<void> {
  if (glide() === "auto") return Promise.resolve();
  return new Promise((done) => {
    const finish = () => {
      clearTimeout(fallback);
      removeEventListener("scrollend", finish, true);
      done();
    };
    // Browsers without scrollend: a smooth scroll is over well within this.
    const fallback = setTimeout(finish, 700);
    addEventListener("scrollend", finish, { capture: true, once: true });
  });
}

/**
 * Turn a list's page: scroll its top back into view first, then swap.
 * The list keeps its height through the swap; a shorter page would
 * otherwise cut the page under the reader and snap it down, so the
 * window glides to the new end before the height is let go.
 */
export async function turnPage(
  selector: string,
  swap: () => void | Promise<void>,
) {
  await revealTop(document.querySelector(selector));
  const list = document.querySelector<HTMLElement>(selector);
  if (!list) return swap();
  list.style.minHeight = `${list.offsetHeight}px`;
  try {
    await swap();
    await tick();
    // The content's own height: the min-height only pads below it.
    const last = list.lastElementChild;
    const natural = last
      ? last.getBoundingClientRect().bottom - list.getBoundingClientRect().top
      : 0;
    const spare = Math.max(0, list.offsetHeight - natural);
    const end =
      document.documentElement.scrollHeight - spare - window.innerHeight;
    if (spare && scrollY > end) {
      scrollTo({ top: Math.max(0, end), behavior: glide() });
      await scrolled();
    }
  } finally {
    list.style.minHeight = "";
  }
}
