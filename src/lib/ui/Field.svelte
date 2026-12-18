<script lang="ts">
  import type { Snippet } from "svelte";
  import Hint from "./Hint.svelte";
  // Wraps one input/textarea in a <label> with a caption. For choices use Select.svelte (custom listbox, not the native picker).
  // Problems are not written here: they float beside the field (tip.ts).
  let {
    label,
    hint,
    figure = false,
    autoGrow = true,
    count,
    children,
  }: {
    label: string;
    hint?: string;
    /** Use the condensed figure face for numeric inputs. */
    figure?: boolean;
    autoGrow?: boolean;
    /** Characters typed so far against the limit, shown as x/max. */
    count?: { length: number; max: number };
    children: Snippet;
  } = $props();

  // A textarea grows with its text (no drag handle), up to its max-height.
  function grow(field: HTMLLabelElement) {
    $effect(() => {
      if (!autoGrow) return;
      const area = field.querySelector("textarea");
      if (!area) return;
      const fit = () => {
        area.style.height = "auto";
        area.style.height = `${area.scrollHeight + 3}px`;
      };
      fit();
      area.addEventListener("input", fit);
      return () => {
        area.removeEventListener("input", fit);
        area.style.height = "";
      };
    });
  }
</script>

<label class="field" class:figure-input={figure} use:grow>
  <span class="field-label">{label}</span>
  {@render children()}
  {#if hint || count}
    <span class="foot">
      {#if hint}<Hint>{hint}</Hint>{/if}
      {#if count}<span
          class="count figure"
          class:near={count.length >= count.max * 0.9}
          class:full={count.length >= count.max}
          aria-label="已輸入 {count.length} 字，上限 {count.max} 字"
          >{count.length}/{count.max}</span
        >{/if}
    </span>
  {/if}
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
  /* Grows with its text (grow above). */
  .field :global(textarea) {
    resize: none;
    overflow-y: auto;
    max-height: 240px;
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
  .field :global([aria-invalid="true"]) {
    border-bottom-color: var(--danger);
  }
  .foot {
    display: flex;
    align-items: baseline;
    gap: 12px;
  }
  .count {
    margin-left: auto;
    font-size: 14px;
    color: var(--text-muted);
    font-variant-numeric: tabular-nums;
  }
  .count.near {
    color: var(--lamp-wait-text);
  }
  .count.full {
    color: var(--danger);
    font-weight: 700;
  }
</style>
