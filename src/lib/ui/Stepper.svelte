<script lang="ts">
  // A number field with our − / ＋ buttons in place of the browser's tiny
  // arrows. The input comes first in the markup so a click on the field's
  // label focuses it (not the − button); the buttons are placed by CSS.
  let {
    value = $bindable(),
    min,
    max,
    step = 1,
    unit,
    name,
    required = false,
    placeholder,
    onchange,
  }: {
    value?: number | null;
    min?: number;
    max?: number;
    step?: number;
    /** Unit for problem tips, e.g. 人. */
    unit?: string;
    /** What the number is, for the buttons' labels. */
    name: string;
    required?: boolean;
    placeholder?: string;
    /** After a step by button or a committed edit. */
    onchange?: () => void;
  } = $props();

  let input = $state<HTMLInputElement>();
  const lowest = $derived(min !== undefined && (value ?? min) <= min);
  const highest = $derived(max !== undefined && (value ?? 0) >= max);

  function by(delta: number) {
    const start = value ?? (delta > 0 ? (min ?? 0) - step : (min ?? 0));
    let next = start + delta;
    if (min !== undefined) next = Math.max(min, next);
    if (max !== undefined) next = Math.min(max, next);
    value = next;
    // Our checks and listeners hear it like typing.
    queueMicrotask(() => {
      input?.dispatchEvent(new Event("input", { bubbles: true }));
      onchange?.();
    });
  }
</script>

<span class="stepper">
  <input
    bind:this={input}
    type="number"
    inputmode="numeric"
    bind:value
    {min}
    {max}
    {step}
    {required}
    {placeholder}
    data-unit={unit}
    onchange={() => onchange?.()}
  />
  <button
    type="button"
    class="less"
    aria-label="減少{name}"
    disabled={lowest}
    onclick={() => by(-step)}>−</button
  >
  <button
    type="button"
    class="more"
    aria-label="增加{name}"
    disabled={highest}
    onclick={() => by(step)}>＋</button
  >
</span>

<style>
  /* As wide as a few digits, not the whole row. */
  .stepper {
    display: inline-flex;
    align-self: flex-start;
    align-items: stretch;
    gap: 6px;
  }
  /* [type] outranks Field's "input { width: 100% }"; on a tie the stylesheet
     loaded last would win, and the box would spill over the next field. */
  .stepper input[type="number"] {
    flex: none;
    width: 88px;
    text-align: center;
  }
  .less {
    order: -1;
  }
  button {
    flex: none;
    width: var(--control-height);
    min-height: var(--control-height);
    border: 2px solid var(--board);
    background: var(--paper);
    color: var(--board);
    font-size: 22px;
    font-weight: 700;
    line-height: 1;
    cursor: pointer;
    transition: background var(--duration-fast) var(--ease-out);
  }
  button:hover:not(:disabled) {
    background: var(--gold-pale);
  }
  button:active:not(:disabled) {
    translate: 0 2px;
  }
  button:focus-visible {
    outline: 3px solid var(--gold-line);
    outline-offset: 2px;
  }
  button:disabled {
    border-style: dashed;
    color: var(--text-muted);
    background: var(--sand-deep);
    cursor: not-allowed;
  }
</style>
