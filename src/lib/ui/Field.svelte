<script lang="ts">
  import type { Snippet } from "svelte";
  // Wraps one input/textarea in a <label> with a caption. For choices use Select.svelte (custom listbox, not the native picker).
  let {
    label,
    hint,
    error,
    figure = false,
    children,
  }: {
    label: string;
    hint?: string;
    error?: string;
    /** Use the condensed figure face for numeric inputs. */
    figure?: boolean;
    children: Snippet;
  } = $props();
</script>

<label class="field" class:figure-input={figure} class:invalid={!!error}>
  <span class="field-label">{label}</span>
  {@render children()}
  {#if error}<span class="error" role="alert">{error}</span>{:else if hint}<span
      class="hint">{hint}</span
    >{/if}
</label>

<style>
  /* Overrides the legacy global label rule (0.82rem / weight 550). */
  .field {
    display: flex;
    flex-direction: column;
    gap: 6px;
    min-width: 0;
    font-size: 16px;
    font-weight: 400;
    line-height: 1.5;
  }
  .field :global(input),
  .field :global(select),
  .field :global(textarea) {
    width: 100%;
    min-width: 0;
    font: inherit;
    font-size: 16px;
    color: var(--text);
    border: 0;
    border-bottom: 3px solid var(--board);
    border-radius: 0;
    background: var(--sand);
    padding: 8px 10px;
    min-height: var(--control-height);
    transition:
      border-color var(--duration-fast) var(--ease-out),
      background var(--duration-fast) var(--ease-out);
  }
  .field :global(textarea) {
    resize: vertical;
  }
  .field :global(:is(input, select, textarea):focus) {
    outline: none;
    border-bottom-color: var(--gold-line);
    background: var(--paper);
  }
  .field :global(:is(input, select, textarea):focus-visible) {
    box-shadow: 0 0 0 2px var(--gold-line);
  }
  .field :global(:is(input, select, textarea):disabled) {
    background: var(--sand-deep);
    color: var(--text-soft);
    border-bottom-style: dashed;
  }
  .figure-input :global(input) {
    height: var(--control-height);
    line-height: 1;
    font-family: var(--font-figure);
    font-size: 26px;
    font-weight: 700;
  }
  .invalid :global(:is(input, select, textarea)) {
    border-bottom-color: var(--danger);
  }
  .hint {
    font-size: 13px;
    color: var(--text-muted);
  }
  .error {
    font-size: 13px;
    font-weight: 700;
    color: var(--danger);
  }
</style>
