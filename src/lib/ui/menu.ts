// Drop-down menus open downward unless that would run under the fixed
// footer (or off screen) while there is more room above the control.
function px(name: string, fallback: number) {
  const value = parseFloat(
    getComputedStyle(document.documentElement).getPropertyValue(name),
  );
  return Number.isFinite(value) ? value : fallback;
}

const VIEWPORT_EDGE = 8;

export function dialogMenuWidth(
  anchorWidth: number,
  minWidth: number,
  viewportWidth: number,
) {
  const available = Math.max(0, viewportWidth - 2 * VIEWPORT_EDGE);
  return Math.min(Math.max(anchorWidth, minWidth), available);
}

/** Svelte action for an absolutely placed menu under its control. */
export function fitMenu(node: HTMLElement, minWidth = 0) {
  const control = node.offsetParent ?? node.parentElement;
  if (!control) return;
  const dialog = node.closest("dialog");
  if (dialog && typeof node.showPopover === "function")
    return floatInDialog(node, control, dialog, minWidth);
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

// A top-layer menu can overlap the fields in a scrollable dialog.
function floatInDialog(
  node: HTMLElement,
  control: Element,
  dialog: HTMLDialogElement,
  minWidth: number,
) {
  const gap = 4;
  const edge = VIEWPORT_EDGE;
  const viewport = window.visualViewport;
  const widthFor = (anchorWidth: number) =>
    dialogMenuWidth(
      anchorWidth,
      minWidth,
      viewport?.width ?? window.innerWidth,
    );
  node.popover = "manual";
  Object.assign(node.style, {
    position: "fixed",
    inset: "auto",
    minWidth: "0",
    margin: "0",
  });
  node.style.width = widthFor(control.getBoundingClientRect().width) + "px";
  node.showPopover();
  const preferredHeight = node.offsetHeight;

  function place() {
    const box = control.getBoundingClientRect();
    const viewportTop = viewport?.offsetTop ?? 0;
    const viewportLeft = viewport?.offsetLeft ?? 0;
    const viewportHeight = viewport?.height ?? window.innerHeight;
    const viewportWidth = viewport?.width ?? window.innerWidth;
    const width = widthFor(box.width);
    const topEdge = viewportTop + edge;
    const bottomEdge = viewportTop + viewportHeight - edge;
    const below = bottomEdge - box.bottom - gap;
    const above = box.top - gap - topEdge;
    const up = preferredHeight > below && above > below;

    node.style.width = width + "px";
    node.style.maxHeight = Math.max(0, up ? above : below) + "px";
    node.style.left =
      Math.max(
        viewportLeft + edge,
        Math.min(box.left, viewportLeft + viewportWidth - edge - width),
      ) + "px";
    node.style.top =
      (up ? box.top - gap - node.offsetHeight : box.bottom + gap) + "px";
  }

  place();
  const resize = new ResizeObserver(place);
  resize.observe(node);
  resize.observe(control);
  resize.observe(dialog);
  window.addEventListener("resize", place);
  window.addEventListener("scroll", place, true);
  viewport?.addEventListener("resize", place);
  viewport?.addEventListener("scroll", place);

  return {
    destroy() {
      resize.disconnect();
      window.removeEventListener("resize", place);
      window.removeEventListener("scroll", place, true);
      viewport?.removeEventListener("resize", place);
      viewport?.removeEventListener("scroll", place);
    },
  };
}
