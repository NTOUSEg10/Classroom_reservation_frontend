<script lang="ts">
  import type { Snippet } from "svelte";
  type Variant = "primary" | "secondary" | "board" | "danger" | "ghost";
  let {
    variant = "secondary",
    size = "md",
    href,
    type = "button",
    form,
    disabled = false,
    onclick,
    label,
    children,
  }: {
    variant?: Variant;
    size?: "md" | "sm" | "lg";
    href?: string;
    type?: "button" | "submit";
    form?: string;
    disabled?: boolean;
    onclick?: (event: MouseEvent) => void;
    /** Accessible name for icon-only buttons. */
    label?: string;
    children: Snippet;
  } = $props();
</script>

{#if href && !disabled}
  <a class="btn {variant} {size}" {href} aria-label={label}
    >{@render children()}</a
  >
{:else}
  <button
    class="btn {variant} {size}"
    {type}
    {form}
    {disabled}
    {onclick}
    aria-label={label}>{@render children()}</button
  >
{/if}

<style>
  .btn {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    gap: 8px;
    border: var(--border) solid var(--board);
    border-radius: var(--radius);
    font: inherit;
    font-weight: 700;
    line-height: 1.2;
    text-decoration: none;
    cursor: pointer;
    transition:
      transform var(--duration-fast) var(--ease-out),
      box-shadow var(--duration-fast) var(--ease-out);
  }
  .md {
    padding: 10px 18px;
    font-size: 15px;
    min-height: var(--control-height);
  }
  .sm {
    padding: 6px 12px;
    font-size: 14px;
    min-height: 36px;
  }
  .lg {
    padding: 14px 22px;
    font-size: 16px;
    min-height: 52px;
  }
  .primary {
    background: var(--gold);
    color: var(--on-gold);
    box-shadow: var(--shadow-press);
  }
  .secondary {
    background: var(--paper);
    color: var(--text);
  }
  .board {
    background: var(--board);
    color: var(--paper);
  }
  .danger {
    background: var(--danger);
    border-color: var(--danger);
    color: var(--paper);
  }
  .ghost {
    background: transparent;
    border-color: var(--line-strong);
    color: var(--text);
  }
  .ghost:hover:not(:disabled) {
    border-color: var(--board);
    background: var(--paper);
  }
  .btn:active:not(:disabled) {
    transform: translateY(2px);
    box-shadow: none;
  }
  .btn:focus-visible {
    outline: 3px solid var(--gold-line);
    outline-offset: 3px;
  }
  .btn:disabled {
    opacity: 1; /* legacy app.css dims every disabled button */
    background: var(--sand-deep);
    color: #6b6b66;
    border: var(--border) dashed var(--line-strong);
    box-shadow: none;
    cursor: not-allowed;
  }
</style>
