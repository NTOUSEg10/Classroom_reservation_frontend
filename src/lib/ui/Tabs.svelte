<script lang="ts" generics="T extends string">
  // Tab bar only; the page renders the panel for `value`.
  let {
    tabs,
    value = $bindable(),
    label,
    onchange,
  }: {
    tabs: { id: T; label: string; count?: number }[];
    value: T;
    label: string;
    onchange?: (value: T) => void;
  } = $props();
  let buttons: HTMLButtonElement[] = $state([]);
  let bar = $state<HTMLDivElement>();
  // Sliding plate under the current tab; null until first measured.
  let plate = $state<{ x: number; y: number; w: number; h: number } | null>(
    null,
  );
  let placed = $state(false);
  function measure() {
    const current = buttons[tabs.findIndex((tab) => tab.id === value)];
    if (!current) return;
    plate = {
      x: current.offsetLeft,
      y: current.offsetTop,
      w: current.offsetWidth,
      h: current.offsetHeight,
    };
  }
  $effect(() => {
    void value;
    void tabs.map((tab) => tab.count);
    measure();
  });
  $effect(() => {
    if (!bar) return;
    const observer = new ResizeObserver(measure);
    observer.observe(bar);
    // Enable sliding only after the first placement has painted.
    const frame = requestAnimationFrame(() => (placed = true));
    return () => {
      observer.disconnect();
      cancelAnimationFrame(frame);
    };
  });
  function pick(next: T) {
    value = next;
    onchange?.(next);
  }
  function keydown(event: KeyboardEvent, index: number) {
    const step =
      event.key === "ArrowRight" ? 1 : event.key === "ArrowLeft" ? -1 : 0;
    if (!step) return;
    event.preventDefault();
    const next = (index + step + tabs.length) % tabs.length;
    pick(tabs[next].id);
    buttons[next]?.focus();
  }
</script>

<div
  class="tabs"
  class:measured={plate !== null}
  role="tablist"
  aria-label={label}
  bind:this={bar}
>
  {#if plate}<span
      class="plate"
      class:placed
      aria-hidden="true"
      style:transform="translate({plate.x}px, {plate.y}px)"
      style:width="{plate.w}px"
      style:height="{plate.h}px"
    ></span>{/if}
  {#each tabs as tab, index (tab.id)}
    <button
      bind:this={buttons[index]}
      type="button"
      role="tab"
      class:on={tab.id === value}
      aria-selected={tab.id === value}
      tabindex={tab.id === value ? 0 : -1}
      onclick={() => pick(tab.id)}
      onkeydown={(event) => keydown(event, index)}
      >{tab.label}{#if tab.count !== undefined}<span class="count figure"
          >{tab.count}</span
        >{/if}</button
    >
  {/each}
</div>

<style>
  .tabs {
    position: relative;
    display: flex;
    flex-wrap: wrap;
    border-bottom: var(--border) solid var(--board);
  }
  button {
    position: relative;
    display: inline-flex;
    align-items: center;
    gap: 8px;
    min-height: 48px;
    margin-bottom: calc(var(--border) * -1);
    border: 0;
    padding: 10px 20px;
    background: transparent;
    color: var(--text-muted);
    font: inherit;
    font-size: 16px;
    font-weight: 700;
    cursor: pointer;
    transition:
      background var(--duration-base) var(--ease-out),
      color var(--duration-base) var(--ease-out);
  }
  .on {
    background: var(--board);
    color: var(--paper);
    box-shadow: inset 0 -4px 0 var(--gold);
  }
  /* Once measured, the sliding plate paints the current tab instead. */
  .measured .on {
    background: transparent;
    box-shadow: none;
  }
  .plate {
    position: absolute;
    top: 0;
    left: 0;
    background: var(--board);
    box-shadow: inset 0 -4px 0 var(--gold);
  }
  .plate.placed {
    transition:
      transform var(--duration-slow) var(--ease-out),
      width var(--duration-slow) var(--ease-out);
  }
  .count {
    font-size: 17px;
  }
  .on .count {
    color: var(--gold);
  }
  button:focus-visible {
    outline: 3px solid var(--gold-line);
    outline-offset: -3px;
  }
</style>
