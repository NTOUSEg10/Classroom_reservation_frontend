<script lang="ts">
  import { tick } from "svelte";
  import { addDays, dateInput, todayClosed } from "#lib/time.ts";
  import Icon from "#lib/components/Icon.svelte";
  import DateStrip from "./DateStrip.svelte";
  import {
    monthGrid,
    shiftMonth,
    shortDate,
    stripDays,
    weekdayLabel,
  } from "./dates";
  // Booking filters show a week strip. Forms can use just the same calendar.
  let {
    value = $bindable(),
    label,
    min = dateInput(),
    max = addDays(dateInput(), 90),
    disabled = false,
    calendarOnly = false,
    initialDate,
    onchange,
  }: {
    value: string;
    label: string;
    min?: string;
    max?: string;
    disabled?: boolean;
    calendarOnly?: boolean;
    initialDate?: string;
    onchange?: (value: string) => void;
  } = $props();

  const id = $props.id();
  const dateSegments = [
    { label: "年", placeholder: "yyyy", length: 4 },
    { label: "月", placeholder: "mm", length: 2 },
    { label: "日", placeholder: "dd", length: 2 },
  ];
  let dateParts = $state(["", "", ""]);
  const dateInputs: HTMLInputElement[] = [];
  let editedValue: string | undefined;
  const days = $derived(stripDays(min, 7));
  // Late in the day today stays on the strip, greyed, with the reason.
  let closedNow = $state(todayClosed());
  $effect(() => {
    if (calendarOnly) return;
    const tick = setInterval(() => (closedNow = todayClosed()), 30_000);
    return () => clearInterval(tick);
  });
  const today = $derived(dateInput());
  const closed = $derived<Record<string, string>>(
    !calendarOnly && closedNow ? { [today]: "今日可借時段已過" } : {},
  );
  const inStrip = $derived(days.some((day) => day.value === value));

  let open = $state(false);
  // Calendar hangs under the trigger; flips to its right edge near the viewport edge.
  let alignEnd = $state(false);
  const CALENDAR_WIDTH = 320;
  const CALENDAR_GAP = 6;
  const VIEWPORT_GAP = 16;
  let view = $state({ year: 2026, month: 1 });
  let focused = $state("");
  let root: HTMLDivElement | undefined = $state();
  let dateEntry: HTMLDivElement | undefined = $state();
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
  const invalidDate = $derived(
    dateParts.every(
      (part, index) => part.length === dateSegments[index].length,
    ) && !value,
  );

  $effect(() => {
    if (disabled) open = false;
  });
  $effect(() => {
    if (calendarOnly && value !== editedValue) {
      editedValue = value;
      dateParts = value ? value.split("-") : ["", "", ""];
    }
  });

  function applyDateParts(parts: string[]) {
    dateParts = parts;
    const candidate = parts.join("-");
    const date = new Date(candidate + "T12:00:00Z");
    editedValue =
      /^\d{4}-\d{2}-\d{2}$/.test(candidate) &&
      Number.isFinite(date.getTime()) &&
      date.toISOString().slice(0, 10) === candidate &&
      inRange(candidate)
        ? candidate
        : "";
    if (editedValue !== value) {
      value = editedValue;
      onchange?.(value);
    }
  }

  function editSegment(index: number, input: HTMLInputElement) {
    const length = dateSegments[index].length;
    const digits = input.value.replace(/\D/g, "").slice(0, length);
    if (input.value !== digits) input.value = digits;
    const parts = [...dateParts];
    parts[index] = digits;
    applyDateParts(parts);
    const next = dateInputs[index + 1];
    if (digits.length === length && next) {
      next.focus();
      next.select();
    }
  }

  function deletePrevious(
    index: number,
    event: Event & { currentTarget: HTMLInputElement },
  ) {
    const input = event.currentTarget;
    if (index === 0 || input.selectionStart !== 0 || input.selectionEnd !== 0)
      return;

    const parts = [...dateParts];
    let previous = index - 1;
    while (previous > 0 && !parts[previous]) previous--;
    const field = dateInputs[previous];
    if (!field) return;

    event.preventDefault();
    parts[previous] = parts[previous].slice(0, -1);
    applyDateParts(parts);
    field.focus();
    const caret = parts[previous].length;
    field.setSelectionRange(caret, caret);
  }

  function padSegment(index: number) {
    if (index === 0 || dateParts[index].length !== 1) return;
    const parts = [...dateParts];
    parts[index] = parts[index].padStart(2, "0");
    applyDateParts(parts);
  }

  function pasteDate(event: ClipboardEvent) {
    const pasted = event.clipboardData?.getData("text").trim();
    const match = pasted?.match(/^(\d{4})[/-]?(\d{2})[/-]?(\d{2})$/);
    if (!match) return;
    event.preventDefault();
    applyDateParts(match.slice(1));
  }

  function pick(next: string) {
    if (disabled || !inRange(next)) return;
    if (calendarOnly) {
      editedValue = next;
      dateParts = next.split("-");
    }
    value = next;
    onchange?.(next);
  }
  async function show() {
    if (disabled) return;
    const anchor =
      [value, initialDate ?? "", min].find(inRange) ?? addDays(min, 1);
    view = {
      year: Number(anchor.slice(0, 4)),
      month: Number(anchor.slice(5, 7)),
    };
    focused = anchor;
    if (!calendarOnly) {
      const left = trigger?.getBoundingClientRect().left ?? 0;
      alignEnd = left + CALENDAR_WIDTH > window.innerWidth - VIEWPORT_GAP;
    }
    open = true;
    await tick();
    focusDay();
  }
  function floatCalendar(node: HTMLDivElement, enabled: boolean) {
    if (!enabled || !dateEntry) return;
    const anchor = dateEntry;

    function place() {
      const box = anchor.getBoundingClientRect();
      const naturalHeight =
        node.scrollHeight + node.offsetHeight - node.clientHeight;
      const below =
        window.innerHeight - box.bottom - CALENDAR_GAP - VIEWPORT_GAP;
      const above = box.top - CALENDAR_GAP - VIEWPORT_GAP;
      const opensAbove = naturalHeight > below && above > below;
      const available = Math.max(0, opensAbove ? above : below);
      const height = Math.min(naturalHeight, available);
      const left = Math.max(
        VIEWPORT_GAP,
        Math.min(box.left, window.innerWidth - node.offsetWidth - VIEWPORT_GAP),
      );
      const top = opensAbove
        ? box.top - CALENDAR_GAP - height
        : box.bottom + CALENDAR_GAP;

      node.style.left = left + "px";
      node.style.top = top + "px";
      node.style.maxHeight = available + "px";
    }

    // A top-layer popup stays above the confirmation dialog's scroll area.
    node.showPopover?.();
    place();
    const resize = new ResizeObserver(place);
    resize.observe(anchor);
    resize.observe(node);
    const dates = node.querySelector('[role="grid"]');
    if (dates) resize.observe(dates);
    window.addEventListener("resize", place);
    window.addEventListener("scroll", place, true);
    return {
      destroy() {
        resize.disconnect();
        window.removeEventListener("resize", place);
        window.removeEventListener("scroll", place, true);
      },
    };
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
    }
  }
  function calendarKey(event: KeyboardEvent) {
    if (event.key === "Escape") {
      event.preventDefault();
      event.stopPropagation();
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
  function focusOutside(event: FocusEvent) {
    if (
      calendarOnly &&
      open &&
      event.relatedTarget instanceof Node &&
      !root?.contains(event.relatedTarget)
    )
      hide(false);
  }
</script>

<svelte:window onpointerdown={outside} />

<div
  class="date-picker"
  class:calendar-only={calendarOnly}
  bind:this={root}
  onfocusout={focusOutside}
>
  {#if calendarOnly}
    <div class="date-field" role="group" aria-labelledby={id + "-label"}>
      <span id={id + "-label"}>{label}</span>
      <div
        class="date-entry"
        class:open
        class:invalid={invalidDate}
        bind:this={dateEntry}
      >
        <div class="date-parts" onpaste={pasteDate}>
          {#each dateSegments as segment, index (segment.label)}
            {#if index > 0}<span aria-hidden="true">/</span>{/if}
            <input
              type="text"
              inputmode="numeric"
              autocomplete="off"
              maxlength={segment.length}
              class:year={index === 0}
              aria-label={label + " " + segment.label}
              aria-invalid={invalidDate || undefined}
              placeholder={segment.placeholder}
              value={dateParts[index]}
              {disabled}
              bind:this={dateInputs[index]}
              oninput={(event) => editSegment(index, event.currentTarget)}
              onkeydown={(event) => {
                if (event.key === "Backspace") deletePrevious(index, event);
              }}
              onbeforeinput={(event) => {
                if (event.inputType === "deleteContentBackward")
                  deletePrevious(index, event);
              }}
              onblur={() => padSegment(index)}
            />
          {/each}
        </div>
        <button
          bind:this={trigger}
          type="button"
          class="calendar-trigger"
          {disabled}
          aria-label={"開啟" + label + "月曆"}
          aria-haspopup="dialog"
          aria-expanded={open}
          aria-controls="{id}-calendar"
          onclick={() => (open ? hide() : show())}
          ><Icon name="calendar" size={18} /></button
        >
      </div>
    </div>
  {:else}
    <DateStrip
      {days}
      value={inStrip ? value : ""}
      {label}
      {closed}
      onchange={(next) => pick(next)}
    />
  {/if}
  <div class="other-wrap">
    {#if !calendarOnly}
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
        <span class="other-value"
          >{inStrip ? "開啟月曆" : shortDate(value)}</span
        >
      </button>
    {/if}

    {#if open}
      <div
        class="calendar"
        class:end={alignEnd}
        id="{id}-calendar"
        popover={calendarOnly ? "manual" : undefined}
        use:floatCalendar={calendarOnly}
        role="dialog"
        aria-label={calendarOnly ? "選擇" + label : "選擇日期"}
        onkeydown={calendarKey}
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
                      class:today={date === (calendarOnly ? today : min)}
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
        <p class="foot">
          {#if !calendarOnly}可預約至 {shortDate(max)}・{/if}方向鍵移動、Esc
          關閉
        </p>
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
  .date-picker.calendar-only,
  .calendar-only .other-wrap {
    display: contents;
  }
  .date-field {
    grid-row: 1;
    display: grid;
    gap: 6px;
    min-width: 0;
  }
  .date-field > span {
    font-size: 14px;
    font-weight: 700;
  }
  .date-entry {
    display: flex;
    align-items: center;
    justify-content: space-between;
    min-width: 0;
    min-height: var(--control-height);
    padding-inline-start: clamp(4px, 2vw, 10px);
    border-bottom: 3px solid var(--board);
    background: var(--sand);
  }
  /* Active while typing a date or while its calendar is open. Focus handed
     back to the calendar button after a pick leaves it at rest. */
  .date-entry:has(input:focus),
  .date-entry.open {
    border-bottom-color: var(--gold-line);
    background: var(--paper);
  }
  .date-entry.invalid {
    border-bottom-color: var(--danger);
  }
  .date-parts {
    display: flex;
    align-items: center;
    min-width: 0;
    white-space: nowrap;
    font-size: clamp(14px, 3.5vw, 16px);
    font-variant-numeric: tabular-nums;
  }
  .date-parts input {
    flex: none;
    width: 1.4em;
    min-width: 0;
    padding: 0;
    border: 0;
    background: transparent;
    color: inherit;
    font: inherit;
    font-variant-numeric: inherit;
    text-align: center;
  }
  .date-parts .year {
    width: 2.45em;
  }
  .date-parts input:nth-of-type(2) {
    width: 1.9em;
  }
  .date-parts input:focus-visible,
  .calendar-trigger:focus-visible {
    outline: 2px solid var(--gold-line);
    outline-offset: 1px;
  }
  .calendar-trigger {
    display: grid;
    place-items: center;
    align-self: stretch;
    flex: 0 0 32px;
    padding: 0;
    border: 0;
    background: transparent;
    color: var(--board);
    cursor: pointer;
  }
  @media (max-width: 370px) {
    .date-entry {
      padding-inline-start: 4px;
    }
    .date-parts {
      font-size: 13px;
    }
    .calendar-trigger {
      flex-basis: 28px;
    }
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
  .calendar-only .calendar {
    position: fixed;
    inset: auto;
    margin: 0;
    overflow-y: auto;
    overscroll-behavior: contain;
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
