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

/** After a page turn, bring the list's top back into view if it left it. */
export function revealTop(selector: string) {
  const element = document.querySelector(selector);
  if (element && element.getBoundingClientRect().top < 0)
    element.scrollIntoView({ block: "start", behavior: "smooth" });
}
