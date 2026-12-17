<script lang="ts">
  import { tooltip } from "./tip";
  import { gsap } from "gsap";
  import Icon from "$lib/components/Icon.svelte";
  // Round refresh: re-runs the search by hand. When a background round finds
  // rooms coming or going it hops (a ball under gravity, one rebound) and
  // shows the count; pressing it then takes the new rows in.
  let {
    pending = 0,
    busy = false,
    onclick,
  }: { pending?: number; busy?: boolean; onclick: () => void } = $props();

  let button: HTMLButtonElement | undefined = $state();
  // Hop again every few seconds while rows wait, so it is not missed.
  const AGAIN_MS = 6_000;
  // Gravity: rise slowing (quad out), fall speeding up (quad in); the
  // rebound keeps 40% of the speed, so it is 16% as high and 40% as long.
  // 100 + 100 + 40 + 40 = 280ms, the longest motion allowed.
  const HOP = 10;
  const T = 0.1;
  const KEEP = 0.4;
  function hop() {
    if (!button || matchMedia("(prefers-reduced-motion: reduce)").matches)
      return;
    gsap
      .timeline()
      .to(button, { y: -HOP, duration: T, ease: "power1.out" })
      .to(button, { y: 0, duration: T, ease: "power1.in" })
      .to(button, {
        y: -HOP * KEEP * KEEP,
        duration: T * KEEP,
        ease: "power1.out",
      })
      .to(button, { y: 0, duration: T * KEEP, ease: "power1.in" });
  }
  $effect(() => {
    if (!pending) return;
    hop();
    const again = setInterval(hop, AGAIN_MS);
    return () => clearInterval(again);
  });
  const label = $derived(
    pending ? `有 ${pending} 筆更新，點此載入` : "重新查詢",
  );
</script>

<button
  bind:this={button}
  type="button"
  class="refresh"
  class:busy
  aria-label={label}
  use:tooltip={label}
  {onclick}
>
  <span class="icon"><Icon name="refresh" size={20} weight={2.6} /></span>
  {#if pending}<span class="count figure" aria-hidden="true">{pending}</span
    >{/if}
</button>

<style>
  .refresh {
    position: relative;
    flex: none;
    display: grid;
    place-items: center;
    width: 40px;
    height: 40px;
    padding: 0;
    border: 0;
    border-radius: 50%;
    background: var(--gold);
    color: var(--board);
    cursor: pointer;
    transition: background var(--duration-fast);
  }
  .refresh:hover {
    background: var(--gold-hover);
  }
  .refresh:active {
    translate: 0 1px;
  }
  /* Same focus ring as every other button. */
  .refresh:focus-visible {
    outline: 3px solid var(--gold-line);
    outline-offset: 3px;
  }
  .icon {
    display: grid;
  }
  .busy .icon {
    animation: spin 0.8s linear infinite;
  }
  .count {
    position: absolute;
    top: -6px;
    right: -8px;
    min-width: 20px;
    height: 20px;
    padding: 0 5px;
    border-radius: 10px;
    background: var(--board);
    color: var(--gold);
    font-size: 13px;
    line-height: 20px;
    text-align: center;
  }
  @keyframes spin {
    to {
      rotate: 360deg;
    }
  }
  @media (prefers-reduced-motion: reduce) {
    .busy .icon {
      animation: none;
    }
  }
</style>
