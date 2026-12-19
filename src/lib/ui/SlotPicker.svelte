<script lang="ts">
  import PeriodPicker from "./PeriodPicker.svelte";
  import TimeRange from "./TimeRange.svelte";
  import { untrack } from "svelte";
  import { hideTip, showTip, tipOn } from "./tip";
  import {
    DAY_END,
    DAY_START,
    checkWindow,
    clockOf,
    lengthLabel,
    occupiedWithin,
    segments,
    withLength,
    type SegmentKind,
    type Span,
    type Window,
  } from "./slots";
  // Pick a value in 10-minute steps with four dropdowns; the track below
  // draws the day at true minutes and tells what lies under the pointer.
  // No default selection.
  let {
    spans = [],
    pastUntil = 0,
    value = $bindable(null),
    disabled = false,
    byPeriod = false,
    onchange,
  }: {
    /** Other people's bookings on this day, in minutes. */
    spans?: Span[];
    /** Today: starts before this minute are over. Other days: 0. */
    pastUntil?: number;
    value?: Window | null;
    disabled?: boolean;
    /** The carried-over value was picked by periods: light them. */
    byPeriod?: boolean;
    onchange?: (value: Window | null) => void;
  } = $props();

  const span = DAY_END - DAY_START;
  const at = (minutes: number) => ((minutes - DAY_START) / span) * 100;
  const quick = [30, 60, 120, 180, 240, 480].map((minutes) => ({
    minutes,
    label: minutes < 60 ? `${minutes} 分` : `${minutes / 60} 小時`,
  }));
  const kindLabel: Record<SegmentKind, string> = {
    past: "已過",
    busy: "已核准占用",
    course: "課程占用",
    closure: "暫停借用",
    pending: "有人申請審核中",
    free: "可借",
  };
  const hours = Array.from(
    { length: 15 },
    (_, index) => DAY_START + index * 60,
  );

  // Local start/end so a start can be chosen before the end; the bound value
  // is set only when both exist, and a reset from outside clears both.
  let start = $state<number | null>(value?.start ?? null);
  let end = $state<number | null>(value?.end ?? null);
  let emitted: Window | null = value;
  $effect.pre(() => {
    if (value === emitted) return;
    emitted = value;
    start = value?.start ?? null;
    end = value?.end ?? null;
  });
  function emit() {
    const next = start !== null && end !== null ? { start, end } : null;
    emitted = next;
    value = next;
    onchange?.(next);
  }

  let periodNote = $state("");
  let periodApplied = $state(false);
  function clear() {
    start = null;
    end = null;
    emit();
  }

  const parts = $derived(segments(spans, pastUntil));
  const check = $derived(checkWindow(value, spans, pastUntil));
  const occupiedInPick = $derived(occupiedWithin(parts, value));
  const summary = $derived(
    parts
      .filter((part) => part.kind !== "free")
      .map(
        (part) =>
          `${kindLabel[part.kind]} ${clockOf(part.from)}–${clockOf(part.to)}`,
      )
      .join("、") || "全天可借",
  );

  let track = $state<HTMLDivElement>();
  // A pick that cannot be sent says why in a bubble on the track, so the
  // form below does not move; it goes once the pick is fixed.
  const problem = $derived(
    check.past
      ? "開始時間已過，請重新選擇。"
      : check.closureOverlap
        ? "此時段暫停借用，請改選時段。"
        : check.courseOverlap
          ? "此時段有課程，請調整借用時間。"
          : check.tooShort
            ? "每次借用至少 30 分鐘。"
            : check.tooLong
              ? "單次借用最長 8 小時。"
              : null,
  );
  $effect(() => {
    const text = problem;
    void value;
    untrack(() => {
      if (!track) return;
      if (text) showTip(track, text, "error");
      else if (tipOn(track)) hideTip(track);
    });
  });
  let tip = $state<{ x: number; text: string } | null>(null);
  function point(event: PointerEvent) {
    if (!track) return;
    const box = track.getBoundingClientRect();
    const ratio = Math.max(
      0,
      Math.min(1, (event.clientX - box.left) / box.width),
    );
    const minute = DAY_START + ratio * span;
    const part = parts.find((item) => minute >= item.from && minute < item.to);
    if (!part) return;
    const mine =
      value && minute >= value.start && minute < value.end ? value : null;
    const overlaps = part.kind !== "free" && part.kind !== "past";
    tip = {
      x: Math.max(8, Math.min(box.width - 8, event.clientX - box.left)),
      text: mine
        ? `${clockOf(mine.start)}–${clockOf(mine.end)} 你選的時段${check.valid ? "" : "（需調整）"}${overlaps ? `・${kindLabel[part.kind]}` : ""}`
        : `${clockOf(part.from)}–${clockOf(part.to)} ${kindLabel[part.kind]}`,
    };
  }
</script>

<div class="slot-picker" class:disabled>
  <p class="hint" aria-live="polite">
    {#if start === null}
      <b>①</b> 選擇開始時間
    {:else if end === null}
      <b>②</b> 選擇結束時間，或用下方快速長度
    {:else}
      已選 <span class="figure">{clockOf(start)}</span>–<span class="figure"
        >{clockOf(end)}</span
      >・{lengthLabel(end - start)}
      {#if check.closureOverlap}<span class="pending-note"
          >與停借時段重疊，請改選時段。</span
        >
      {:else if check.courseOverlap}<span class="pending-note"
          >與課程重疊，請改選時段。</span
        >
      {:else if check.conflict}<span class="pending-note"
          >與已核准的借用重疊，仍可送出申請。管理員核准時會再檢查時段。</span
        >
      {:else if check.pendingOverlap}<span class="pending-note"
          >有人申請中，送出後由管理者決定</span
        >{/if}
    {/if}
  </p>

  <div class="controls">
    <div class="field">
      <span class="eyebrow">TIME・時段</span>
      <TimeRange
        bind:start
        bind:end
        earliest={Math.max(DAY_START, pastUntil)}
        {disabled}
        onchange={emit}
      />
    </div>
    <div class="field">
      <span class="eyebrow">LENGTH・快速長度</span>
      <div class="quick" role="group" aria-label="快速長度">
        {#each quick as option (option.minutes)}
          <button
            type="button"
            class:on={value !== null &&
              value.end - value.start === option.minutes}
            disabled={disabled || start === null}
            onclick={() => {
              end = withLength(start!, option.minutes).end;
              emit();
            }}>{option.label}</button
          >
        {/each}
        {#if start !== null}
          <button type="button" class="clear" {disabled} onclick={clear}
            >清除</button
          >
        {/if}
      </div>
    </div>
  </div>

  <div class="field">
    <span class="eyebrow"
      >PERIOD・節次<span class="note" class:applied={periodApplied}
        >{periodNote}</span
      >{#if periodApplied}<button
          type="button"
          class="note-clear"
          {disabled}
          onclick={clear}>清除</button
        >{/if}</span
    >
    <PeriodPicker
      bind:start
      bind:end
      earliest={Math.max(DAY_START, pastUntil)}
      {disabled}
      compact
      adopt={byPeriod}
      bind:note={periodNote}
      bind:applied={periodApplied}
      onchange={emit}
    />
  </div>

  <div class="timeline">
    <div
      class="track"
      data-tip-align="end"
      bind:this={track}
      role="img"
      aria-label="當日時段：{summary}"
      onpointermove={point}
      onpointerdown={point}
      onpointerleave={() => (tip = null)}
    >
      {#each parts as part (part.from)}
        {#if part.kind !== "free"}<span
            class="part {part.kind}"
            style:left="{at(part.from)}%"
            style:width="{at(part.to) - at(part.from)}%"
          ></span>{/if}
      {/each}
      {#each hours.slice(1, -1) as hour (hour)}<i
          class="tick"
          style:left="{at(hour)}%"
        ></i>{/each}
      {#if value}
        <span
          class="pick"
          class:bad={!check.valid}
          style:left="{at(value.start)}%"
          style:width="{at(value.end) - at(value.start)}%"
        ></span>
        {#each occupiedInPick as item (item.from)}<span
            class="part {item.kind} over-pick"
            style:left="{at(item.from)}%"
            style:width="{at(item.to) - at(item.from)}%"
          ></span>{/each}
      {/if}
      {#if pastUntil - DAY_START >= 40}<span
          class="past-tag"
          aria-hidden="true"
          style:width="{at(Math.min(pastUntil, DAY_END))}%">已過</span
        >{/if}
      {#if tip}<span class="tip" style:left="{tip.x}px" aria-hidden="true"
          >{tip.text}</span
        >{/if}
    </div>
    <div class="hours" aria-hidden="true">
      {#each hours as hour (hour)}<span class="figure" style:left="{at(hour)}%"
          >{clockOf(hour).slice(0, 2)}</span
        >{/each}
    </div>
  </div>

  <ul class="legend" aria-label="圖例">
    <li><span class="swatch free"></span>可借</li>
    <li><span class="swatch busy"></span>已核准占用</li>
    {#if spans.some((span) => span.kind === "closure")}
      <li><span class="swatch closure"></span>暫停借用</li>
    {/if}
    <li><span class="swatch pending"></span>有人申請審核中</li>
    <li><span class="swatch chosen"></span>你選的時段</li>
    {#if pastUntil > DAY_START}<li>
        <span class="swatch past"></span>已過時段
      </li>{/if}
  </ul>
</div>

<style>
  .slot-picker {
    display: flex;
    flex-direction: column;
    gap: 14px;
  }
  /* Fixed height: switching between ①/②/已選 must not move the track. */
  .hint {
    height: 32px;
    line-height: 32px;
    margin: 0;
    font-size: 16px;
    font-weight: 700;
  }
  .hint b {
    color: var(--gold-text);
  }
  .hint .figure {
    font-size: 22px;
    line-height: 1;
  }
  .timeline {
    display: flex;
    flex-direction: column;
    gap: 6px;
    margin-top: 14px; /* set the track apart from the controls above */
  }
  /* The day at true proportions: 1px of width is the same minutes everywhere. */
  .track {
    position: relative;
    height: 72px;
    border: var(--border) solid var(--board);
    background: var(--paper);
    touch-action: pan-y;
  }
  .part,
  .pick,
  .tick,
  .past-tag {
    position: absolute;
    top: 0;
    bottom: 0;
  }
  .tick {
    width: 1px;
    background: var(--line);
    pointer-events: none;
  }
  .part.past,
  .swatch.past {
    background: var(--past);
  }
  .part.busy,
  .part.course,
  .part.closure,
  .swatch.closure,
  .swatch.busy {
    --stripe-color: var(--lamp-busy);
    background: repeating-linear-gradient(
      135deg,
      var(--stripe-color) 0 4px,
      var(--paper) 4px 9px
    );
  }
  .part.pending,
  .swatch.pending {
    --stripe-color: var(--lamp-wait);
    background: repeating-linear-gradient(
      135deg,
      var(--stripe-color) 0 4px,
      var(--paper) 4px 9px
    );
  }
  .pick,
  .swatch.chosen {
    background: var(--gold);
  }
  .pick {
    box-shadow:
      inset 0 3px 0 var(--gold-line),
      inset 0 -3px 0 var(--gold-line);
  }
  /* A pick that cannot be sent shows red edges over the clash. */
  .pick.bad {
    box-shadow:
      inset 0 3px 0 var(--lamp-busy),
      inset 0 -3px 0 var(--lamp-busy);
    opacity: 0.85;
  }
  /* Let the selected color and its edges show through the booking stripes. */
  .part.over-pick {
    top: 3px;
    bottom: 3px;
    background: repeating-linear-gradient(
      135deg,
      var(--stripe-color) 0 2px,
      transparent 2px 9px
    );
  }
  .past-tag {
    left: 0;
    display: flex;
    align-items: center;
    justify-content: center;
    color: var(--text-soft);
    font-size: 13px;
    font-weight: 700;
    letter-spacing: 0.2em;
    pointer-events: none;
  }
  .tip {
    position: absolute;
    bottom: calc(100% + 8px);
    z-index: 2;
    transform: translateX(-50%);
    padding: 6px 10px;
    /* Same look as the floating tips (FloatingTip). */
    border: 2px solid var(--board);
    background: var(--gold);
    color: var(--board);
    font-size: 13px;
    font-weight: 700;
    white-space: nowrap;
    pointer-events: none;
  }
  .hours {
    position: relative;
    height: 20px;
    font-size: 14px;
    font-weight: 500;
    color: var(--text-muted);
  }
  .hours span {
    position: absolute;
    transform: translateX(-50%);
  }
  .hours span:first-child {
    transform: none;
  }
  .hours span:last-child {
    transform: translateX(-100%);
  }
  /* Phone: every other hour, or the labels run together. */
  @media (max-width: 720px) {
    .hours span:nth-child(even) {
      display: none;
    }
  }
  .quick {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 8px;
  }
  /* Label above, control below, as in the search filters. */
  .controls {
    display: flex;
    flex-wrap: wrap;
    align-items: flex-start;
    gap: 16px 32px;
  }
  .field {
    display: flex;
    flex-direction: column;
    gap: 8px;
    min-width: 0;
  }
  .note {
    margin-left: 10px;
    font-family: var(--font-body);
    font-size: 12px;
    font-weight: 500;
    letter-spacing: 0;
    color: var(--text-muted);
  }
  .note.applied {
    font-weight: 700;
    color: var(--text);
  }
  .note-clear {
    margin-left: 10px;
    padding: 0;
    border: 0;
    background: none;
    color: var(--text-soft);
    font-family: var(--font-body);
    font-size: 12px;
    font-weight: 700;
    letter-spacing: 0;
    text-decoration: underline;
    text-underline-offset: 3px;
    cursor: pointer;
  }
  .note-clear:focus-visible {
    outline: 3px solid var(--gold-line);
    outline-offset: 2px;
  }
  .quick button {
    height: var(--control-height);
    padding: 0 12px;
    border: var(--border) solid var(--board);
    border-radius: var(--radius);
    background: var(--paper);
    color: var(--text);
    font: inherit;
    font-size: 14px;
    font-weight: 700;
    cursor: pointer;
  }
  .quick button.on {
    background: var(--board);
    color: var(--paper);
  }
  .quick button:disabled {
    border-color: var(--line-strong);
    border-style: dashed;
    color: var(--text-muted);
    cursor: not-allowed;
  }
  .quick .clear {
    border-color: transparent;
    background: transparent;
    text-decoration: underline;
  }
  .quick button:focus-visible {
    outline: 3px solid var(--gold-line);
    outline-offset: 2px;
  }
  .pending-note {
    margin-left: 12px;
    padding: 2px 8px;
    border-left: 4px solid var(--lamp-wait);
    background: var(--lamp-wait-halo);
    color: var(--lamp-wait-text);
    font-size: 13px;
    vertical-align: 2px;
    white-space: nowrap;
  }
  /* Phone: no room on the line; the stripes on the pick show it, and
     screen readers still hear it. */
  @media (max-width: 720px) {
    .pending-note {
      position: absolute;
      width: 1px;
      height: 1px;
      overflow: hidden;
      clip-path: inset(50%);
    }
  }
  .legend {
    display: flex;
    flex-wrap: wrap;
    gap: 18px;
    margin: 0;
    padding: 0;
    list-style: none;
    font-size: 13px;
    color: var(--text-soft);
  }
  .legend li {
    display: inline-flex;
    align-items: center;
    gap: 6px;
  }
  .swatch {
    width: 18px;
    height: 14px;
    border: 1px solid var(--line-strong);
  }
  .swatch.busy {
    border-color: var(--lamp-busy);
  }
  .swatch.pending {
    border-color: var(--lamp-wait);
  }
  .swatch.chosen {
    border-color: var(--gold-line);
  }
  .swatch.free {
    background: var(--paper);
  }
</style>
