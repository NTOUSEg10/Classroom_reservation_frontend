<script lang="ts" module>
  export type DateOption = { value: string; weekday: string; day: string };
</script>

<script lang="ts">
  let {
    days,
    value = $bindable(),
    label,
    closed = {},
    onchange,
  }: {
    days: DateOption[];
    value: string;
    label: string;
    /** Days shown but not choosable, with the reason given on hover. */
    closed?: Record<string, string>;
    onchange?: (value: string) => void;
  } = $props();
  function pick(next: string) {
    if (closed[next]) return;
    value = next;
    onchange?.(next);
  }
</script>

<div class="strip" role="group" aria-label={label}>
  {#each days as day (day.value)}
    {@const reason = closed[day.value]}
    <button
      type="button"
      class:on={day.value === value}
      class:closed={!!reason}
      aria-pressed={day.value === value}
      aria-disabled={reason ? "true" : undefined}
      aria-label="{day.value} {day.weekday}{reason ? `，${reason}` : ''}"
      onclick={() => pick(day.value)}
      ><span class="wk">{day.weekday}</span><span class="num figure"
        >{day.day}</span
      >{#if reason}<span class="note" role="tooltip">{reason}</span
        >{/if}</button
    >
  {/each}
</div>

<style>
  .strip {
    display: flex;
    flex-wrap: wrap;
    gap: 8px;
  }
  button {
    position: relative;
    width: 64px;
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 2px;
    padding: 8px 0;
    border: var(--border) solid var(--board);
    border-radius: var(--radius);
    background: var(--paper);
    color: var(--text);
    font: inherit;
    cursor: pointer;
    transition: background var(--duration-fast) var(--ease-out);
  }
  .on {
    background: var(--board);
    color: var(--paper);
    box-shadow: inset 0 4px 0 var(--gold);
  }
  /* Still on the strip (today), but nothing left to book. */
  .closed {
    border-color: var(--line);
    border-style: dashed;
    background: transparent;
    color: var(--text-muted);
    cursor: not-allowed;
  }
  .closed:active {
    transform: none;
  }
  .note {
    position: absolute;
    top: calc(100% + 8px);
    left: 0;
    z-index: var(--z-header);
    padding: 6px 10px;
    background: var(--board);
    color: var(--paper);
    font-size: 13px;
    font-weight: 700;
    white-space: nowrap;
    opacity: 0;
    visibility: hidden;
    transition:
      opacity var(--duration-fast) var(--ease-out),
      visibility var(--duration-fast);
  }
  .closed:hover .note,
  .closed:focus-visible .note {
    opacity: 1;
    visibility: visible;
  }
  .wk {
    font-size: 13px;
  }
  .num {
    font-size: 28px;
  }
  button:active {
    transform: translateY(2px);
  }
  /* Phone: the whole week fits one row. */
  @media (max-width: 720px) {
    .strip {
      flex-wrap: nowrap;
      gap: 4px;
      width: 100%;
    }
    button {
      flex: 1 1 0;
      width: auto;
      min-width: 0;
    }
    .num {
      font-size: 24px;
    }
  }
  button:focus-visible {
    outline: 3px solid var(--gold-line);
    outline-offset: 2px;
  }
</style>
