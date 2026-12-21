<script lang="ts" generics="T extends string">
  import type { Snippet } from "svelte";
  // Tab bar only; the page renders the panel for `value`. `end` puts a
  // control (sort, filter) on the same line, at the right.
  let {
    tabs,
    value = $bindable(),
    label,
    onchange,
    end,
  }: {
    /** alert: a red dot at the tab's top right; the text is for screen
     * readers only. */
    tabs: { id: T; label: string; count?: number; alert?: string }[];
    value: T;
    label: string;
    onchange?: (value: T) => void;
    end?: Snippet;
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
  // On a phone the bar scrolls sideways: keep the current tab in view.
  $effect(() => {
    const current = buttons[tabs.findIndex((tab) => tab.id === value)];
    if (!current || !bar || bar.scrollWidth <= bar.clientWidth) return;
    bar.scrollTo({
      left: current.offsetLeft - (bar.clientWidth - current.offsetWidth) / 2,
      behavior: placed ? "smooth" : "auto",
    });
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

<div class="tabbar">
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
          >{/if}{#if tab.alert}<span class="alert" role="status"
            ><span class="sr-only">{tab.alert}</span></span
          >{/if}</button
      >
    {/each}
  </div>
  {#if end}<div class="end">{@render end()}</div>{/if}
</div>

<style>
  .tabbar {
    display: flex;
    flex-wrap: wrap;
    align-items: flex-end;
    gap: 8px 16px;
    border-bottom: var(--border) solid var(--board);
  }
  .tabs {
    position: relative;
    display: flex;
    flex-wrap: wrap;
  }
  /* Same height as a tab, centred like its text. */
  .end {
    align-self: flex-start;
    display: flex;
    align-items: center;
    height: 48px;
    padding-top: 4px; /* tabs reach 2px over the rule: match their centre */
    margin-left: auto;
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
  .alert {
    position: absolute;
    top: 8px;
    right: 8px;
    width: 8px;
    height: 8px;
    border-radius: 50%;
    background: var(--lamp-busy);
    box-shadow: 0 0 0 2px var(--paper);
  }
  .on .count {
    color: var(--gold);
  }
  button:focus-visible {
    outline: 3px solid var(--gold-line);
    outline-offset: -3px;
  }
  /* Phone: one row that scrolls sideways; a filter beside it drops below. */
  @media (max-width: 720px) {
    .tabbar {
      flex-direction: column;
      flex-wrap: nowrap; /* one wrapped line would be as wide as all tabs */
      align-items: stretch;
      gap: 0;
    }
    .tabs {
      flex-wrap: nowrap;
      overflow-x: auto;
      scrollbar-width: none;
    }
    .tabs::-webkit-scrollbar {
      display: none;
    }
    button {
      flex: none;
      min-height: 44px;
      padding: 8px 14px;
      font-size: 15px;
      white-space: nowrap;
    }
    .end {
      align-self: stretch;
      justify-content: flex-end;
      height: 44px;
      margin-left: 0;
      padding: 0;
      border-top: 1px solid var(--line);
    }
    /* A tab with no filter leaves no empty row. */
    .end:not(:has(*)) {
      display: none;
    }
  }
</style>
