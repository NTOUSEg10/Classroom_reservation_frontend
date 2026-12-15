<script lang="ts">
  import {
    CELL_COUNT,
    MAX_CELLS,
    cellTime,
    checkSelection,
    emptyPick,
    lengthLabel,
    pickCell,
    selectionCells,
    setLength,
    type PickState,
  } from "./slots";
  // 08:00–22:00 in 30-minute cells. No default selection: the first click sets
  // the start, the second click (later cell) sets the end; quick lengths extend
  // from the chosen start.
  let {
    busy = [],
    pending = [],
    past = [],
    pick = $bindable(emptyPick),
    disabled = false,
    onchange,
  }: {
    /** Cell indexes already taken (approved / checked out). */
    busy?: number[];
    /** Cell indexes with someone else's pending request. */
    pending?: number[];
    /** Cell indexes that have already started today. */
    past?: number[];
    pick?: PickState;
    disabled?: boolean;
    onchange?: (pick: PickState) => void;
  } = $props();

  const cells = Array.from({ length: CELL_COUNT }, (_, index) => index);
  const quick = [
    { cells: 1, label: "30 分" },
    { cells: 2, label: "1 小時" },
    { cells: 4, label: "2 小時" },
    { cells: 6, label: "3 小時" },
    { cells: 8, label: "4 小時" },
    { cells: MAX_CELLS, label: "8 小時" },
  ];

  const busySet = $derived(new Set(busy));
  const pendingSet = $derived(new Set(pending));
  const pastSet = $derived(new Set(past));
  const chosen = $derived(new Set(selectionCells(pick.selection)));
  const check = $derived(
    checkSelection(pick.selection, [...busy, ...past], pending),
  );
  const length = $derived(
    pick.selection ? pick.selection.end - pick.selection.start : 0,
  );

  function update(next: PickState) {
    pick = next;
    onchange?.(next);
  }
  function cellLabel(index: number) {
    const range = `${cellTime(index)}–${cellTime(index + 1)}`;
    if (pastSet.has(index)) return `${range} 已過`;
    if (busySet.has(index)) return `${range} 已占用`;
    if (pendingSet.has(index)) return `${range} 有人申請中`;
    return `${range} 可借`;
  }
</script>

<div class="slot-picker" class:disabled>
  <p class="hint" aria-live="polite">
    {#if !pick.selection}
      <b>①</b> 點選開始時段
    {:else if pick.awaitingEnd}
      <b>②</b> 點選結束時段，或用下方快速長度
    {:else}
      已選 <span class="figure">{cellTime(pick.selection.start)}</span>–<span
        class="figure">{cellTime(pick.selection.end)}</span
      >・{lengthLabel(length)}
    {/if}
  </p>

  <div class="grid" role="group" aria-label="選擇借用時段">
    <!-- Hour labels fill the first row (two cells each); cells flow into the second. -->
    {#each cells.filter((index) => index % 2 === 0) as index (index)}
      <span class="hour figure" aria-hidden="true"
        >{cellTime(index).slice(0, 2)}</span
      >
    {/each}
    {#each cells as index (index)}
      <button
        type="button"
        class="cell"
        class:hour-start={index % 2 === 0}
        class:busy={busySet.has(index)}
        class:past={pastSet.has(index)}
        class:pending={pendingSet.has(index)}
        class:chosen={chosen.has(index)}
        class:first={pick.selection?.start === index}
        class:last={pick.selection?.end === index + 1}
        disabled={disabled || busySet.has(index) || pastSet.has(index)}
        aria-pressed={chosen.has(index)}
        aria-label={cellLabel(index)}
        onclick={() => update(pickCell(pick, index))}
      ></button>
    {/each}
  </div>

  <div class="quick" role="group" aria-label="快速長度">
    <span class="field-label">快速長度</span>
    {#each quick as option (option.cells)}
      <button
        type="button"
        class:on={length === option.cells && !pick.awaitingEnd}
        disabled={disabled || !pick.selection}
        onclick={() => update(setLength(pick, option.cells))}
        >{option.label}</button
      >
    {/each}
    {#if pick.selection}
      <button
        type="button"
        class="clear"
        {disabled}
        onclick={() => update(emptyPick)}>清除</button
      >
    {/if}
  </div>

  {#if check.conflict}
    <p class="message danger" role="alert">
      所選時段包含已占用或已過的時段，請重新選擇。
    </p>
  {:else if check.tooLong}
    <p class="message danger" role="alert">單次借用最長 8 小時。</p>
  {:else if check.pendingOverlap}
    <p class="message wait">所選時段有人申請中，送出後由管理者決定。</p>
  {/if}

  <ul class="legend" aria-label="圖例">
    <li><span class="swatch free"></span>可借</li>
    <li><span class="swatch chosen"></span>已選</li>
    <li><span class="swatch pending"></span>有人申請中</li>
    <li><span class="swatch busy"></span>已占用</li>
  </ul>
</div>

<style>
  .slot-picker {
    display: flex;
    flex-direction: column;
    gap: 14px;
  }
  /* Fixed height: switching between ①/②/已選 must not move the grid. */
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
  .grid {
    display: grid;
    grid-template-columns: repeat(28, minmax(0, 1fr));
    row-gap: 4px;
  }
  .hour {
    grid-column: span 2;
    padding-left: 4px;
    border-left: 1px solid var(--line-strong);
    font-size: 13px;
    line-height: 1.2;
    color: var(--text-muted);
  }
  .cell {
    height: 44px;
    min-width: 0;
    border: 1px solid var(--line);
    border-left-width: 0;
    background: var(--paper);
    cursor: pointer;
    transition: background var(--duration-fast) var(--ease-out);
  }
  .cell.hour-start {
    border-left: 1px solid var(--line-strong);
  }
  .cell:disabled {
    opacity: 1; /* legacy app.css dims every disabled button */
  }
  .cell:hover:not(:disabled) {
    background: var(--gold-pale);
  }
  .cell.pending,
  .swatch.pending {
    background: repeating-linear-gradient(
      -45deg,
      var(--lamp-wait) 0 2px,
      var(--lamp-wait-halo) 2px 7px
    );
  }
  .cell.busy,
  .swatch.busy {
    background: repeating-linear-gradient(
      -45deg,
      var(--lamp-busy) 0 2px,
      var(--lamp-busy-halo) 2px 7px
    );
    cursor: not-allowed;
  }
  .cell.past {
    background: var(--sand-deep);
    border-color: var(--sand-deep);
    cursor: not-allowed;
  }
  .cell.chosen,
  .swatch.chosen {
    background: var(--gold);
    border-color: var(--gold-line);
  }
  /* One continuous gold bar: half-hour seams vanish, hour seams stay faint. */
  .cell.chosen {
    border-color: var(--gold-line);
    border-left-color: var(--gold);
    border-right-color: var(--gold);
  }
  .cell.chosen.hour-start {
    border-left-color: var(--gold-line);
  }
  .cell.chosen.first {
    box-shadow: inset 4px 0 0 var(--board);
  }
  .cell.chosen.last {
    border-right-color: var(--gold-line);
  }
  .cell:focus-visible {
    outline: 3px solid var(--board);
    outline-offset: 1px;
    position: relative;
    z-index: 1;
  }
  .disabled .cell {
    cursor: not-allowed;
  }
  .quick {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 8px;
  }
  .quick .field-label {
    margin-right: 4px;
  }
  .quick button {
    min-height: 36px;
    padding: 4px 12px;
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
    opacity: 1; /* legacy app.css dims every disabled button */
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
  .message {
    margin: 0;
    padding: 10px 14px;
    font-size: 14px;
    font-weight: 700;
    border-left: 4px solid;
  }
  .danger {
    color: var(--lamp-busy-text);
    background: var(--lamp-busy-halo);
    border-color: var(--lamp-busy);
  }
  .wait {
    color: var(--lamp-wait-text);
    background: var(--lamp-wait-halo);
    border-color: var(--lamp-wait);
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
  .swatch.free {
    background: var(--paper);
  }
</style>
