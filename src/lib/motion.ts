import { gsap } from "gsap";

/*
 * Signage motion. Targets are marked with data-motion attributes so styling
 * refactors cannot silently disconnect them:
 *   data-motion="title"  page title that flips down like a plate
 *   data-motion="item"   list entry that is hung onto the board in turn
 * Every motion ends within 280ms (README, contracts/frontend.md).
 */
type Motion = {
  kind: "page" | "results" | "status" | "location";
  key?: unknown;
};

const MAX_ITEMS = 12;

// Controls remain visible and usable throughout every transition.
export function motion(node: HTMLElement, initial: Motion) {
  let options = initial;
  let media: gsap.MatchMedia | undefined;
  let generation = 0;
  const play = () => {
    const current = ++generation;
    media?.revert();
    queueMicrotask(() => {
      if (current !== generation || !node.isConnected) return;
      media = gsap.matchMedia();
      media.add(
        "(prefers-reduced-motion: no-preference)",
        () => {
          if (options.kind === "page") flipTitle(node);
          else if (options.kind === "results") hangItems(node);
          else if (options.kind === "status") lightUp(node);
          else dropPin(node);
        },
        node,
      );
    });
  };
  // A status only signals a change, never its first appearance.
  if (options.kind !== "status") play();
  return {
    update(next: Motion) {
      if (next.kind === options.kind && next.key === options.key) return;
      options = next;
      play();
    },
    destroy() {
      generation++;
      media?.revert();
    },
  };
}

function flipTitle(node: HTMLElement) {
  const title = node.querySelector<HTMLElement>('[data-motion="title"]');
  if (!title) return;
  gsap.fromTo(
    title,
    { rotateX: -75, opacity: 0.4, transformPerspective: 600 },
    {
      rotateX: 0,
      opacity: 1,
      duration: 0.28,
      ease: "back.out(1.6)",
      transformOrigin: "50% 0%",
      clearProps: "transform,opacity",
    },
  );
}

function hangItems(node: HTMLElement) {
  const items = [
    ...node.querySelectorAll<HTMLElement>('[data-motion="item"]'),
  ].slice(0, MAX_ITEMS);
  if (!items.length) return;
  // Table rows live in a scroll box: a tilt or overshoot of even 1px would
  // flash its scrollbars, so rows only slide down and never swing past.
  const row = items[0].tagName === "TR";
  gsap.fromTo(
    items,
    {
      y: row ? -6 : -10,
      rotate: row ? 0 : -0.6,
      opacity: 0.5,
      transformOrigin: "50% 0%",
    },
    {
      y: 0,
      rotate: 0,
      opacity: 1,
      duration: 0.2,
      ease: row ? "power2.out" : "back.out(1.4)",
      stagger: { amount: 0.08 },
      clearProps: "transform,opacity",
    },
  );
}

function lightUp(node: HTMLElement) {
  gsap.fromTo(
    node,
    { scale: 0.97, opacity: 0.8 },
    {
      scale: 1,
      opacity: 1,
      duration: 0.16,
      ease: "expo.out",
      clearProps: "transform,opacity",
    },
  );
}

function dropPin(node: HTMLElement) {
  gsap.fromTo(
    node,
    { y: -18, opacity: 0.6 },
    {
      y: 0,
      opacity: 1,
      duration: 0.28,
      ease: "back.out(2.2)",
      clearProps: "transform,opacity",
    },
  );
}

const reduced = () =>
  typeof matchMedia === "function" &&
  matchMedia("(prefers-reduced-motion: reduce)").matches;

/**
 * Svelte out-transition for a handled entry leaving a list (≤200ms).
 * Slides left: overflow on the start side never grows a scroll box.
 */
export function leave(_node: Element) {
  return {
    duration: reduced() ? 0 : 200,
    css: (t: number) =>
      `opacity: ${t}; transform: translateX(${(t - 1) * 24}px);`,
  };
}

/** Duration for animate:flip so remaining entries close the gap. */
export const closeGap = () => ({ duration: reduced() ? 0 : 200 });
