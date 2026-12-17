<script lang="ts">
  import { tooltip } from "./tip";
  import { PERIODS, periodRange, periodsIn, pickPeriod } from "./periods";
  import { clockOf } from "./slots";
  // 第 1–11 節 as quick picks: one click takes a period, a click on a later one
  // extends to it. Periods already started today are disabled.
  let {
    start = $bindable(null),
    end = $bindable(null),
    earliest = 0,
    disabled = false,
    compact = false,
    adopt = false,
    note = $bindable(""),
    applied = $bindable(false),
    onchange,
  }: {
    start?: number | null;
    end?: number | null;
    earliest?: number;
    disabled?: boolean;
    /** Without the 節次 label and status line, for a form that names the
     * field itself and shows `note` beside its own label. */
    compact?: boolean;
    /** The first window that arrives (e.g. carried over in a link) came
     * from periods: light them if it lies on period bounds. */
    adopt?: boolean;
    /** Out: the status line text, for a compact picker's host to show. */
    note?: string;
    /** Out: whether the time came from the periods. */
    applied?: boolean;
    onchange?: () => void;
  } = $props();

  let anchor = $state<number | null>(null);
  // Only a window this picker placed lights its periods; a typed or
  // suggested time that happens to cover a period stays unlit.
  let placed = $state<string | null>(null);
  const current = $derived(`${start}-${end}`);
  let adopted = false;
  $effect.pre(() => {
    if (!adopt || adopted || start === null || end === null) return;
    adopted = true;
    if (periodRange({ start, end })) placed = `${start}-${end}`;
  });
  $effect.pre(() => {
    if (placed !== null && current !== placed) {
      anchor = null;
      placed = null;
    }
  });
  const lit = $derived(
    placed !== null && placed === current && start !== null && end !== null
      ? periodsIn({ start, end })
      : [],
  );

  function pick(index: number) {
    const next = pickPeriod(anchor, index);
    anchor = next.anchor;
    start = next.window.start;
    end = next.window.end;
    placed = `${start}-${end}`;
    onchange?.();
  }
  /** Forget the picked periods (the host resets the time itself). */
  export function clear() {
    anchor = null;
    placed = null;
  }
  // Which periods the time came from, so a lit chip never goes unexplained.
  const status = $derived.by(() => {
    if (PERIODS.every((period) => period.start < earliest))
      return "今天的節次都已過";
    if (!lit.length || start === null || end === null)
      return "點節次即套用該節上課時間";
    const first = lit[0];
    const last = lit[lit.length - 1];
    const which = first === last ? `第 ${first} 節` : `第 ${first}–${last} 節`;
    const applied = `已套用${which}　${clockOf(start)}–${clockOf(end)}`;
    return anchor !== null ? `${applied}・再點後面的節次可延長` : applied;
  });
  $effect.pre(() => {
    note = status;
    applied = lit.length > 0;
  });
</script>

<div class="period-picker">
  <div class="periods" class:compact role="group" aria-label="依節次選擇">
    {#if !compact}<span class="field-label">節次</span>{/if}
    {#each PERIODS as period, index (period.number)}
      <button
        type="button"
        class:on={lit.includes(period.number)}
        class:anchor={anchor === index}
        aria-pressed={lit.includes(period.number)}
        aria-label="第 {period.number} 節 {clockOf(period.start)} 至 {clockOf(
          period.end,
        )}"
        use:tooltip={`第 ${period.number} 節 ${clockOf(period.start)}–${clockOf(
          period.end,
        )}`}
        disabled={disabled || period.start < earliest}
        onclick={() => pick(index)}
      >
        <b class="figure">{period.number}</b>
        <small class="figure">{clockOf(period.start)}</small>
      </button>
    {/each}
  </div>
  {#if !compact}
    <p class="status" class:applied={lit.length > 0} aria-live="polite">
      {status}
    </p>
  {/if}
</div>

<style>
  .periods {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 6px;
  }
  .periods .field-label {
    margin-right: 6px;
  }
  button {
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    min-width: 48px;
    height: var(--control-height);
    padding: 2px 4px;
    border: var(--border) solid var(--board);
    border-radius: var(--radius);
    background: var(--paper);
    color: var(--text);
    font: inherit;
    line-height: 1.1;
    cursor: pointer;
  }
  button b {
    font-size: 18px;
  }
  button small {
    font-size: 12px;
    color: var(--text-muted);
  }
  button.on {
    background: var(--gold);
    color: var(--on-gold);
    border-color: var(--gold-line);
  }
  button.on small {
    color: var(--on-gold);
  }
  /* First period of a range still waiting for its end. */
  button.anchor {
    box-shadow: inset 0 -4px 0 var(--board);
  }
  button:disabled {
    border-color: var(--line-strong);
    border-style: dashed;
    background: var(--sand-deep);
    color: var(--text-muted);
    cursor: not-allowed;
  }
  button:focus-visible {
    outline: 3px solid var(--gold-line);
    outline-offset: 2px;
  }
  .period-picker {
    display: flex;
    flex-direction: column;
    gap: 6px;
  }
  .status {
    margin: 0;
    font-size: 13px;
    line-height: 1.4;
    color: var(--text-muted);
  }
  .status.applied {
    color: var(--text);
    font-weight: 700;
  }
</style>
