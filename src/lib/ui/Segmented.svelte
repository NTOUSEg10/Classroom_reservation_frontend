<script lang="ts" generics="T extends string">
  let {
    options,
    value = $bindable(),
    label,
    onchange,
  }: {
    options: { value: T; label: string }[];
    value: T;
    label: string;
    onchange?: (value: T) => void;
  } = $props();
  function pick(next: T) {
    value = next;
    onchange?.(next);
  }
</script>

<div class="seg" role="group" aria-label={label}>
  {#each options as option (option.value)}
    <button
      type="button"
      class:on={option.value === value}
      aria-pressed={option.value === value}
      onclick={() => pick(option.value)}>{option.label}</button
    >
  {/each}
</div>

<style>
  .seg {
    display: inline-flex;
    flex-wrap: wrap;
    border: var(--border) solid var(--board);
    background: var(--paper);
  }
  button {
    min-height: calc(var(--control-height) - 2 * var(--border));
    border: 0;
    padding: 8px 16px;
    background: transparent;
    color: var(--text);
    font: inherit;
    font-size: 15px;
    font-weight: 700;
    cursor: pointer;
    transition:
      background var(--duration-base) var(--ease-out),
      box-shadow var(--duration-base) var(--ease-out);
  }
  .on {
    background: var(--board);
    color: var(--paper);
    box-shadow: inset 0 -4px 0 var(--gold);
  }
  button:focus-visible {
    outline: 3px solid var(--gold-line);
    outline-offset: -3px;
  }
</style>
