// Drop-down menus open downward unless that would run under the fixed
// footer (or off screen) while there is more room above the control.
function px(name: string, fallback: number) {
  const value = parseFloat(
    getComputedStyle(document.documentElement).getPropertyValue(name),
  );
  return Number.isFinite(value) ? value : fallback;
}

/** Svelte action for an absolutely placed menu under its control. */
export function fitMenu(node: HTMLElement) {
  const control = node.offsetParent ?? node.parentElement;
  if (!control) return;
  const box = control.getBoundingClientRect();
  const height = node.getBoundingClientRect().height + 4;
  const below = window.innerHeight - px("--footer-height", 44) - box.bottom;
  const above = box.top - px("--header-height", 68);
  const up = height > below && above > below;
  node.dataset.side = up ? "up" : "down";
  // Opened upward, the menu keeps its first height while a search narrows
  // it, so the search box above the options stays where it was.
  if (up) node.style.height = `${height - 4}px`;
}
