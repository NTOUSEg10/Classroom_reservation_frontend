<script lang="ts">
  import { tick } from "svelte";
  import { addDays, dateInput, todayClosed } from "#lib/time.ts";
  import DateStrip from "./DateStrip.svelte";
  import {
    monthGrid,
    shiftMonth,
    shortDate,
    stripDays,
    weekdayLabel,
  } from "./dates";
  // Seven-day strip from `min`, plus a custom month calendar for later dates
  // (the native date input opens the platform picker on Apple devices).
  let {
    value = $bindable(),
    label,
    min = dateInput(),
    max = addDays(dateInput(), 90),
    disabled = false,
    onchange,
  }: {
    value: string;
    label: string;
    min?: string;
    max?: string;
    disabled?: boolean;
    onchange?: (value: string) => void;
  } = $props();

  const id = $props.id();
  const days = $derived(stripDays(min, 7));
  // Late in the day today stays on the strip, greyed, with the reason.
  let closedNow = $state(todayClosed());
  $effect(() => {
    const tick = setInterval(() => (closedNow = todayClosed()), 30_000);
    return () => clearInterval(tick);
  });
  const today = $derived(dateInput());
  const closed = $derived<Record<string, string>>(
    closedNow ? { [today]: "今日可借時段已過" } : {},
  );
  const inStrip = $derived(days.some((day) => day.value === value));

  let open = $state(false);
  // Calendar hangs under the trigger; flips to its right edge near the viewport edge.
  let alignEnd = $state(false);
  const CALENDAR_WIDTH = 320;
  const VIEWPORT_GAP = 16;
  let view = $state({ year: 2026, month: 1 });
  let focused = $state("");
  let root: HTMLDivElement | undefined = $state();
  let trigger: HTMLButtonElement | undefined = $state();
  let grid: HTMLDivElement | undefined = $state();

  const weeks = $derived(monthGrid(view.year, view.month));
  const canPrev = $derived(
    `${view.year}-${String(view.month).padStart(2, "0")}` > min.slice(0, 7),
  );
  const canNext = $derived(
    `${view.year}-${String(view.month).padStart(2, "0")}` < max.slice(0, 7),
  );
  const inRange = (date: string) => date >= min && date <= max && !closed[date];

  function pick(next: string) {
    if (!inRange(next)) return;
    value = next;
    onchange?.(next);
  }
  async function show() {
    if (disabled) return;
    const anchor = inRange(value)
      ? value
      : inRange(min)
        ? min
        : addDays(min, 1);
    view = {
      year: Number(anchor.slice(0, 4)),
      month: Number(anchor.slice(5, 7)),
    };
    focused = anchor;
    const left = trigger?.getBoundingClientRect().left ?? 0;
    alignEnd = left + CALENDAR_WIDTH > window.innerWidth - VIEWPORT_GAP;
    open = true;
    await tick();
    focusDay();
  }
  function hide(returnFocus = true) {
    open = false;
    if (returnFocus) trigger?.focus();
  }
  function focusDay() {
    grid?.querySelector<HTMLButtonElement>(`[data-date="${focused}"]`)?.focus();
  }
  async function moveFocus(next: string) {
    if (!inRange(next)) return;
    focused = next;
    view = { year: Number(next.slice(0, 4)), month: Number(next.slice(5, 7)) };
    await tick();
    focusDay();
  }
  function changeMonth(delta: number) {
    view = shiftMonth(view.year, view.month, delta);
  }
  function key(event: KeyboardEvent) {
    const steps: Record<string, number> = {
      ArrowLeft: -1,
      ArrowRight: 1,
      ArrowUp: -7,
      ArrowDown: 7,
    };
    if (event.key in steps) {
      event.preventDefault();
      void moveFocus(addDays(focused, steps[event.key]));
    } else if (event.key === "PageUp" || event.key === "PageDown") {
      event.preventDefault();
      void moveFocus(addDays(focused, event.key === "PageUp" ? -30 : 30));
    } else if (event.key === "Escape") {
      event.preventDefault();
      hide();
    }
  }
  function choose(date: string) {
    pick(date);
    hide();
  }
  function outside(event: PointerEvent) {
    if (open && root && !root.contains(event.target as Node)) hide(false);
  }
</script>

<svelte:window onpointerdown={outside} />

<div class="date-picker" bind:this={root}>
  <DateStrip
    {days}
    value={inStrip ? value : ""}
    {label}
    {closed}
    onchange={(next) => pick(next)}
  />
  <div class="other-wrap">
    <button
      bind:this={trigger}
      type="button"
      class="other"
      class:on={!inStrip}
      {disabled}
      aria-haspopup="dialog"
      aria-expanded={open}
      aria-controls="{id}-calendar"
      onclick={() => (open ? hide() : show())}
    >
      <span class="other-label">其他日期</span>
      <span class="other-value">{inStrip ? "開啟月曆" : shortDate(value)}</span>
    </button>

    {#if open}
      <div
        class="calendar"
        class:end={alignEnd}
        id="{id}-calendar"
        role="dialog"
        aria-label="選擇日期"
        tabindex="-1"
      >
        <div class="head">
          <button
            type="button"
            class="nav"
            aria-label="上個月"
            disabled={!canPrev}
            onclick={() => changeMonth(-1)}>‹</button
          >
          <strong aria-live="polite"
            ><span class="figure">{view.year}</span> 年
            <span class="figure">{view.month}</span> 月</strong
          >
          <button
            type="button"
            class="nav"
            aria-label="下個月"
            disabled={!canNext}
            onclick={() => changeMonth(1)}>›</button
          >
        </div>
        <div class="grid" role="grid" bind:this={grid} tabindex="-1">
          <div class="row" role="row">
            {#each ["一", "二", "三", "四", "五", "六", "日"] as name (name)}
              <span class="dow" role="columnheader">{name}</span>
            {/each}
          </div>
          {#each weeks as week, index (index)}
            <div class="row" role="row">
              {#each week as date, column (column)}
                {#if date}
                  <span role="gridcell" aria-selected={date === value}>
                    <button
                      type="button"
                      class="day"
                      class:selected={date === value}
                      class:today={date === min}
                      data-date={date}
                      disabled={!inRange(date)}
                      tabindex={date === focused ? 0 : -1}
                      aria-label="{date} {weekdayLabel(date)}"
                      onclick={() => choose(date)}
                      onkeydown={key}
                      ><span class="figure">{Number(date.slice(8))}</span
                      ></button
                    >
                  </span>
                {:else}
                  <span role="gridcell"></span>
                {/if}
              {/each}
            </div>
          {/each}
        </div>
        <p class="foot">可預約至 {shortDate(max)}・方向鍵移動、Esc 關閉</p>
      </div>
    {/if}
  </div>
</div>

<style>
  .date-picker {
    display: flex;
    flex-wrap: wrap;
    align-items: stretch;
    gap: 8px;
  }
  .other-wrap {
    position: relative;
    display: flex;
  }
  .other {
    display: flex;
    flex-direction: column;
    justify-content: center;
    align-items: flex-start;
    gap: 2px;
    min-width: 108px;
    padding: 8px 12px;
    border: var(--border) dashed var(--board);
    border-radius: var(--radius);
    background: var(--paper);
    color: var(--text);
    font: inherit;
    cursor: pointer;
  }
  .other.on {
    border-style: solid;
    background: var(--board);
    color: var(--paper);
    box-shadow: inset 0 4px 0 var(--gold);
  }
  .other:disabled {
    opacity: 1;
    color: var(--text-muted);
    cursor: not-allowed;
  }
  .other-label {
    font-size: 13px;
  }
  .other-value {
    font-size: 15px;
    font-weight: 700;
  }
  .other:focus-visible {
    outline: 3px solid var(--gold-line);
    outline-offset: 2px;
  }
  .calendar {
    position: absolute;
    top: calc(100% + 6px);
    left: 0;
    z-index: calc(var(--z-header) + 1);
    width: 320px;
    max-width: calc(100vw - 32px);
    padding: 14px;
    background: var(--paper);
    border: var(--border) solid var(--board); /* flat: no offset shadow under a menu */
    animation: drop var(--duration-base) var(--ease-out);
  }
  .calendar.end {
    left: auto;
    right: 0;
  }
  .head {
    display: flex;
    align-items: center;
    justify-content: space-between;
    margin-bottom: 10px;
  }
  .head strong {
    font-size: 16px;
  }
  .head .figure {
    font-size: 22px;
  }
  .nav {
    width: 36px;
    height: 36px;
    border: var(--border) solid var(--board);
    border-radius: var(--radius);
    background: var(--paper);
    color: var(--board);
    font-size: 20px;
    line-height: 1;
    cursor: pointer;
  }
  .nav:disabled {
    opacity: 1;
    border-style: dashed;
    border-color: var(--line-strong);
    color: var(--line-strong);
    cursor: not-allowed;
  }
  .row {
    display: grid;
    grid-template-columns: repeat(7, 1fr);
    gap: 2px;
  }
  .dow {
    padding: 4px 0;
    text-align: center;
    font-size: 12px;
    font-weight: 700;
    color: var(--text-muted);
  }
  .day {
    width: 100%;
    aspect-ratio: 1;
    border: 1px solid transparent;
    border-radius: var(--radius);
    background: transparent;
    color: var(--text);
    cursor: pointer;
  }
  .day .figure {
    font-size: 18px;
  }
  .day:hover:not(:disabled) {
    background: var(--gold-pale);
  }
  .day.today {
    border-color: var(--gold-line);
  }
  .day.selected {
    background: var(--board);
    color: var(--paper);
    box-shadow: inset 0 -3px 0 var(--gold);
  }
  .day:disabled {
    opacity: 1;
    color: var(--line-strong);
    cursor: not-allowed;
  }
  .day:focus-visible {
    outline: 3px solid var(--gold-line);
    outline-offset: 1px;
  }
  .foot {
    margin: 10px 0 0;
    font-size: 12px;
    color: var(--text-muted);
  }
  @keyframes drop {
    from {
      opacity: 0;
      transform: translateY(-4px);
    }
  }
</style>
