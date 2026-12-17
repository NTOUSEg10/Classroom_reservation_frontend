<script lang="ts">
  import type { Conflict } from "#lib/types.ts";
  import { dateInput, formatTime } from "#lib/time.ts";
  import { shortDate } from "./dates";
  import { lampForStatus } from "./lamps";
  // The bookings a pending request overlaps, oldest request first (as the
  // server sends them). Two show; the rest open on request.
  let {
    conflicts,
    open = false,
  }: {
    conflicts: Conflict[];
    /** Show every one from the start (detail sheet). */
    open?: boolean;
  } = $props();

  const SHOWN = 2;
  let expanded = $state(false);
  const all = $derived(open || expanded);
  const shown = $derived(all ? conflicts : conflicts.slice(0, SHOWN));
  const stamp = (iso: string) =>
    `${shortDate(dateInput(new Date(iso)))} ${formatTime(iso)}`;
</script>

<div class="conflicts">
  <ol>
    {#each shown as conflict (conflict.id)}
      {@const lamp = lampForStatus(conflict.status)}
      <li class={lamp.tone === "wait" ? "wait" : "held"}>
        <span class="who"
          ><b>{conflict.user_name || "借用人"}</b><span class="state"
            >{lamp.label}</span
          ></span
        >
        <span class="when figure"
          >{formatTime(conflict.starts_at)}–{formatTime(conflict.ends_at)}</span
        >
        <span class="applied">登記 {stamp(conflict.created_at)}</span>
      </li>
    {/each}
  </ol>
  {#if !open && conflicts.length > SHOWN}
    <button
      type="button"
      class="more"
      aria-expanded={expanded}
      onclick={() => (expanded = !expanded)}
      >{expanded ? "收合" : `顯示全部 ${conflicts.length} 筆`}</button
    >
  {/if}
</div>

<style>
  .conflicts {
    display: flex;
    flex-direction: column;
    gap: 4px;
    margin-top: 6px;
  }
  ol {
    display: flex;
    flex-direction: column;
    gap: 4px;
    margin: 0;
    padding: 0;
    list-style: none;
  }
  li {
    display: flex;
    flex-direction: column;
    padding: 4px 8px;
    border: 1px solid var(--line);
    border-left: 3px solid var(--lamp-wait);
    border-radius: var(--radius);
    background: var(--paper);
    font-size: 12px;
    line-height: 1.45;
  }
  li.held {
    border-left-color: var(--lamp-busy);
  }
  .who {
    display: flex;
    gap: 6px;
    align-items: baseline;
    min-width: 0;
  }
  .who b {
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  .state {
    flex-shrink: 0;
    color: var(--lamp-wait-text);
  }
  li.held .state {
    color: var(--lamp-busy-text);
  }
  .when,
  .applied {
    color: var(--text-muted);
  }
  .more {
    align-self: flex-start;
    padding: 0;
    border: 0;
    background: none;
    color: var(--gold-text);
    font: inherit;
    font-size: 12px;
    font-weight: 700;
    cursor: pointer;
    text-decoration: underline;
  }
  .more:focus-visible {
    outline: 2px solid var(--gold-line);
    outline-offset: 2px;
  }
</style>
