<script lang="ts">
  let {
    label,
    pressed = $bindable(false),
    onchange,
  }: {
    label: string;
    pressed?: boolean;
    onchange?: (pressed: boolean) => void;
  } = $props();
  function toggle() {
    pressed = !pressed;
    onchange?.(pressed);
  }
</script>

<button
  type="button"
  class="chip"
  class:on={pressed}
  aria-pressed={pressed}
  onclick={toggle}
  ><span class="mark" aria-hidden="true">{pressed ? "✓" : "+"}</span
  >{label}</button
>

<style>
  .chip {
    display: inline-flex;
    align-items: center;
    gap: 6px;
    min-height: var(--control-height);
    padding: 4px 14px;
    border: var(--border) solid var(--line-strong);
    border-radius: var(--radius);
    background: var(--paper);
    color: var(--text-soft);
    font: inherit;
    font-size: 14px;
    font-weight: 700;
    cursor: pointer;
    transition:
      background var(--duration-fast) var(--ease-out),
      border-color var(--duration-fast) var(--ease-out);
  }
  /* Fixed slot so swapping + and ✓ never changes the chip width. */
  .mark {
    display: inline-block;
    width: 1em;
    text-align: center;
  }
  .on {
    border-color: var(--gold-line);
    background: var(--gold-pale);
    color: var(--gold-deep);
  }
  .chip:active {
    transform: translateY(2px);
  }
  .chip:focus-visible {
    outline: 3px solid var(--gold-line);
    outline-offset: 2px;
  }
</style>
