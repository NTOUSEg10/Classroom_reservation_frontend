<script lang="ts" generics="T extends string">
  import { tooltip } from "./tip";
  let {
    options,
    value = $bindable(),
    label,
    onchange,
  }: {
    /** disabled: shown but not pickable; reason says why on hover/focus. */
    options: { value: T; label: string; disabled?: boolean; reason?: string }[];
    value: T;
    label: string;
    onchange?: (value: T) => void;
  } = $props();
  function pick(next: T) {
    if (options.find((option) => option.value === next)?.disabled) return;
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
      aria-disabled={option.disabled || undefined}
      use:tooltip={option.disabled ? option.reason : undefined}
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
  /* aria-disabled, not disabled: it still takes hover and focus, so its
     reason can show. Looks like a disabled Button; the padding gives up the
     border's width so the option keeps its size. */
  button[aria-disabled="true"] {
    padding: calc(8px - var(--border)) calc(16px - var(--border));
    background: var(--sand-deep);
    color: #6b6b66;
    border: var(--border) dashed var(--line-strong);
    box-shadow: none;
    cursor: not-allowed;
  }
  button:focus-visible {
    outline: 3px solid var(--gold-line);
    outline-offset: -3px;
  }
</style>
