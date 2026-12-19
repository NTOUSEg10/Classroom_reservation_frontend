<script lang="ts">
  import { onDestroy, tick } from "svelte";
  import { untrack } from "svelte";
  import { hideTip, tips, type Anchor, type Tone } from "./tip";
  // The one floating tip (see tip.ts): gold with navy text, an arrow to its
  // field, below it or above when there is no room. Shown in the top layer
  // (popover), so dialogs, tables and the sticky header never clip it.

  // One per tone, so a hover tip never takes the place of an error.
  let { tone }: { tone: Tone } = $props();
  const tip = tips[untrack(() => tone)];
  const ID = `floating-tip-${untrack(() => tone)}`;
  let box = $state<HTMLDivElement>();
  let sideNow = $state<"below" | "above">("below");
  let left = $state(0);
  let top = $state(0);
  let arrow = $state(16);
  // How much of the tip is under the sticky header or footer: it slides
  // beneath them like the page does, not over them. -20 leaves the arrow.
  let clipTop = $state(-20);
  let clipBottom = $state(-20);
  let frame = 0;
  let described: Anchor | undefined;

  // Controls a tip must not cover, so a bubble never hides the next button.
  const CONTROLS =
    'button, a[href], input:not([type="hidden"]), select, textarea, summary, [role="button"], [role="tab"], [tabindex]:not([tabindex="-1"]), .floating-tip:popover-open';
  type Box = { left: number; top: number; right: number; bottom: number };
  /** The other controls the box would sit over. */
  function under(area: Box, anchor: Anchor) {
    const hit: DOMRect[] = [];
    for (const node of document.querySelectorAll<HTMLElement>(CONTROLS)) {
      if (
        node === box ||
        node === anchor ||
        anchor.contains(node) ||
        node.contains(anchor)
      )
        continue;
      const r = node.getBoundingClientRect();
      if (
        r.width &&
        r.height &&
        r.left < area.right &&
        r.right > area.left &&
        r.top < area.bottom &&
        r.bottom > area.top
      )
        hit.push(r);
    }
    return hit;
  }
  // Where the tip sits is chosen when it appears (and when its field
  // changes size), then kept while the page scrolls, so it does not hop.
  type Spot = { side: "below" | "above"; left: number };
  let chosen: { tip: unknown; key: string; spot: Spot } | null = null;

  function place() {
    const current = $tip;
    if (!current || !box) return;
    const anchor = current.anchor;
    const at = anchor.getBoundingClientRect();
    // Gone, or hidden with a closed dialog: no tip pointing at nothing.
    if (!anchor.isConnected || (!at.width && !at.height)) return hideTip();
    const width = box.offsetWidth;
    const height = box.offsetHeight;
    const gap = 10;
    // A wide field may ask for its tip at its end (data-tip-align="end").
    const end = anchor.dataset.tipAlign === "end";
    const start = Math.max(
      8,
      Math.min(end ? at.right - width : at.left, innerWidth - width - 8),
    );
    const topOf = (side: Spot["side"]) =>
      side === "below" ? at.bottom + gap : at.top - gap - height;
    const fits = (side: Spot["side"]) =>
      side === "below"
        ? topOf(side) + height <= innerHeight - 8
        : topOf(side) >= 8;
    // Its own menu open below it (time, select): the tip goes above.
    const menu = anchor.getAttribute("aria-expanded") === "true";
    const key = `${width}x${height}:${at.width}x${at.height}:${menu}:${innerWidth}`;
    if (!chosen || chosen.tip !== current || chosen.key !== key) {
      const sides: Spot["side"][] = menu
        ? ["above", "below"]
        : ["below", "above"];
      const open = sides.filter(fits);
      // Never hide another button: try each side at the field's start, then
      // slid along a wide field past what is in the way; else the first.
      let spot: Spot = { side: open[0] ?? sides[0], left: start };
      search: for (const side of open) {
        const y = topOf(side);
        let x = start;
        for (let tries = 0; tries < 4; tries++) {
          const hit = under(
            { left: x, right: x + width, top: y - 8, bottom: y + height + 8 },
            anchor,
          );
          if (!hit.length) {
            spot = { side, left: x };
            break search;
          }
          x = Math.max(...hit.map((r) => r.right)) + 12;
          if (x + width > Math.min(at.right, innerWidth - 8)) break;
        }
      }
      chosen = { tip: current, key, spot };
    }
    let side = chosen.spot.side;
    // Scrolled so the kept side is off screen: flip rather than vanish.
    if (!fits(side)) {
      const other = side === "below" ? "above" : "below";
      if (fits(other)) side = other;
    }
    sideNow = side;
    // In a dialog the page's bars are behind the backdrop: nothing to clear.
    const page = !anchor.closest("dialog");
    const bar = (selector: string) =>
      page ? document.querySelector(selector)?.getBoundingClientRect() : null;
    const headerBottom = bar(".app-header")?.bottom ?? 0;
    const footerTop = bar(".site-footer")?.top ?? innerHeight;
    left = chosen.spot.left;
    top = topOf(side);
    clipTop = Math.max(-20, headerBottom - top);
    clipBottom = Math.max(-20, top + height - footerTop);
    // The arrow points near the field's start (or its middle, if narrow),
    // or near the tip's own corner when it sits at the field's end or was
    // slid along it.
    const aim = end
      ? left + 20
      : Math.max(at.left + Math.min(24, at.width / 2), left + 24);
    arrow = Math.max(14, Math.min(width - 14, aim - left));
  }
  function follow() {
    place();
    frame = requestAnimationFrame(follow);
  }

  // An error tip goes when the cursor leaves its field.
  function left_(event: Event) {
    const current = $tip;
    if (!current || current.tone !== "error") return;
    const next = (event as FocusEvent).relatedTarget as Node | null;
    if (next && (current.anchor.contains(next) || box?.contains(next))) return;
    hideTip(current.anchor);
  }

  $effect(() => {
    const current = $tip;
    cancelAnimationFrame(frame);
    described?.removeAttribute("aria-describedby");
    described = undefined;
    if (!current || !box) {
      if (box?.matches(":popover-open")) box.hidePopover();
      return;
    }
    // Read out with the field: errors as an alert, others as its description.
    if (current.tone === "info") {
      current.anchor.setAttribute("aria-describedby", ID);
      described = current.anchor;
    }
    current.anchor.addEventListener("focusout", left_);
    if (!box.matches(":popover-open")) box.showPopover?.();
    void tick().then(() => {
      follow();
      // After a submit: a short shake says "the problem is here", even when
      // the field was already on screen and nothing scrolled.
      if (
        current.nudge &&
        !matchMedia("(prefers-reduced-motion: reduce)").matches
      )
        box?.animate(
          [
            { transform: "translateX(0)" },
            { transform: "translateX(-6px)" },
            { transform: "translateX(6px)" },
            { transform: "translateX(-3px)" },
            { transform: "translateX(0)" },
          ],
          { duration: 280, easing: "ease-out" },
        );
    });
    return () => current.anchor.removeEventListener("focusout", left_);
  });
  onDestroy(() => cancelAnimationFrame(frame));
</script>

<div
  bind:this={box}
  id={ID}
  popover="manual"
  class="tip floating-tip {sideNow}"
  class:error={$tip?.tone === "error"}
  role={$tip?.tone === "error" ? "alert" : "tooltip"}
  style:left="{left}px"
  style:top="{top}px"
  style:--arrow="{arrow}px"
  style:clip-path="inset({clipTop}px -20px {clipBottom}px -20px)"
>
  {#if $tip}
    {#if $tip.tone === "error" || $tip.anchor.dataset.tipIcon === "warning"}<svg
        class="bang"
        viewBox="0 0 20 20"
        aria-hidden="true"
        ><circle cx="10" cy="10" r="10" /><rect
          class="ink"
          x="8.9"
          y="4.4"
          width="2.2"
          height="7.6"
          rx="1.1"
        /><circle class="ink" cx="10" cy="14.9" r="1.35" /></svg
      >{/if}<span class="text">{$tip.text}</span>
  {/if}
</div>

<style>
  .tip {
    position: fixed;
    inset: auto;
    margin: 0;
    display: flex;
    align-items: flex-start;
    gap: 8px;
    width: max-content;
    max-width: min(400px, calc(100vw - 16px));
    padding: 8px 12px;
    border: 2px solid var(--board);
    background: var(--gold);
    color: var(--board);
    font-size: 14px;
    font-weight: 700;
    line-height: 1.45;
    overflow: visible;
    pointer-events: none;
    animation: tip-in var(--duration-fast) var(--ease-out);
  }
  /* a tip may hold a second line ("\n") */
  .text {
    white-space: pre-line;
  }
  .tip:not(:popover-open) {
    display: none;
  }
  /* Arrow: navy outline with a gold fill, pointing at the field. */
  .tip::before,
  .tip::after {
    content: "";
    position: absolute;
    left: var(--arrow);
    translate: -50% 0;
    border: 8px solid transparent;
  }
  .below::before {
    bottom: 100%;
    border-bottom-color: var(--board);
  }
  .below::after {
    bottom: calc(100% - 3px);
    border-bottom-color: var(--gold);
  }
  .above::before {
    top: 100%;
    border-top-color: var(--board);
  }
  .above::after {
    top: calc(100% - 3px);
    border-top-color: var(--gold);
  }
  .bang {
    flex: none;
    width: 20px;
    height: 20px;
    margin-top: 0.5px;
    fill: var(--danger);
  }
  .bang .ink {
    fill: var(--white, #fff);
  }
  @keyframes tip-in {
    from {
      opacity: 0;
      translate: 0 -4px;
    }
  }
  .above {
    animation-name: tip-in-above;
  }
  @keyframes tip-in-above {
    from {
      opacity: 0;
      translate: 0 4px;
    }
  }
</style>
