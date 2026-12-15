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

<div class="tabs" role="tablist" aria-label={label}>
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
    display: flex;
    flex-wrap: wrap;
    border-bottom: var(--border) solid var(--board);
  }
  button {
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
