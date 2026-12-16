<script lang="ts">
  import { DAY_END, DAY_START } from "./slots";
  // Compact 08–22 bar: hatched busy/pending ranges and an optional selection box.
  type Range = { from: number; to: number; kind: "busy" | "wait" };
  let {
    ranges = [],
    selection,
    past,
    label,
  }: {
    /** Minutes after midnight, half-open. */
    ranges?: Range[];
    selection?: { from: number; to: number } | null;
    /** Minutes after midnight before which today is already over. */
    past?: number;
    label: string;
  } = $props();
  const span = DAY_END - DAY_START;
  const pos = (from: number, to: number) => {
    const a = Math.max(DAY_START, Math.min(DAY_END, from));
    const b = Math.max(DAY_START, Math.min(DAY_END, to));
    return `left:${((a - DAY_START) / span) * 100}%;width:${((b - a) / span) * 100}%`;
  };
  const ticks = ["08", "11", "14", "17", "20", "22"];
</script>

<div class="day-bar">
  <div class="track" role="img" aria-label={label}>
    {#if past && past > DAY_START}<span
        class="range past"
        style={pos(DAY_START, past)}
      ></span>{/if}
    {#each ranges as range, index (index)}
      <span class="range {range.kind}" style={pos(range.from, range.to)}></span>
    {/each}
    {#if selection}<span
        class="selection"
        style={pos(selection.from, selection.to)}
      ></span>{/if}
  </div>
  <div class="ticks figure" aria-hidden="true">
    {#each ticks as tick (tick)}<span>{tick}</span>{/each}
  </div>
</div>

<style>
  .day-bar {
    display: flex;
    flex-direction: column;
    gap: 4px;
  }
  .track {
    position: relative;
    height: 16px;
    background: #edeae3;
    border: 1px solid var(--line);
  }
  .range {
    position: absolute;
    top: 0;
    bottom: 0;
  }
  .past {
    background: var(--line-strong);
    opacity: 0.55;
  }
  .busy {
    background: repeating-linear-gradient(
      135deg,
      var(--lamp-busy) 0 4px,
      transparent 4px 8px
    );
  }
  .wait {
    background: repeating-linear-gradient(
      135deg,
      var(--lamp-wait) 0 4px,
      transparent 4px 8px
    );
  }
  .selection {
    position: absolute;
    top: -3px;
    bottom: -3px;
    border: 2px solid var(--gold-line);
  }
  .ticks {
    display: flex;
    justify-content: space-between;
    font-size: 12px;
    font-weight: 500;
    color: var(--text-muted);
  }
</style>
