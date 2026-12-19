<script lang="ts">
  import { tick } from "svelte";
  import { fitMenu } from "./menu";
  // One two-digit time part (hour or minute) that takes typing or a pick from
  // its list. Two digits commit and hand focus on (onfilled); a typed value
  // snaps to the nearest allowed option, e.g. minutes 07 → 05, 08 → 10.
  let {
    value = $bindable(null),
    options,
    label,
    placeholder = "--",
    suggested = false,
    disabled = false,
    onchange,
    onfilled,
    onback,
  }: {
    value?: number | null;
    /** Allowed values, ascending. */
    options: number[];
    label: string;
    placeholder?: string;
    suggested?: boolean;
    disabled?: boolean;
    onchange?: (value: number) => void;
    /** Called after a commit by typing or picking, to move to the next part. */
    onfilled?: () => void;
    /** Backspace in an empty field: hand back to the previous part. */
    onback?: () => void;
  } = $props();

  const id = $props.id();
  const listId = `${id}-list`;
  const pad = (n: number) => String(n).padStart(2, "0");

  let input = $state<HTMLInputElement>();
  let open = $state(false);
  let typed = $state<string | null>(null);
  let active = $state(0);
  let keyboardNavigation = $state(false);

  // Typing narrows the list: "1" → 10–19, "9" → 09 (single digit as itself).
  const matches = (option: number, text: string) =>
    pad(option).startsWith(text) || String(option) === text;
  const shown = $derived(
    typed ? options.filter((option) => matches(option, typed!)) : options,
  );

  export function focus() {
    input?.focus();
    input?.select();
  }
  /** Take focus from the next part and delete this part's last digit. */
  export async function eraseLast() {
    if (!input || disabled) return;
    const text = typed ?? (value === null ? "" : pad(value));
    input.focus();
    typed = text.slice(0, -1);
    keyboardNavigation = false;
    open = true;
    active = 0;
    await tick();
    input.setSelectionRange(typed.length, typed.length);
  }

  const nearest = (n: number) =>
    options.reduce(
      (best, option) =>
        Math.abs(option - n) < Math.abs(best - n) ? option : best,
      options[0],
    );

  function commit(next: number, advance: boolean) {
    typed = null;
    open = false;
    if (!options.length) return;
    const snapped = nearest(next);
    if (snapped !== value) {
      value = snapped;
      onchange?.(snapped);
    }
    if (advance) onfilled?.();
  }

  function show() {
    if (disabled) return;
    keyboardNavigation = false;
    open = true;
    const index = shown.findIndex((option) => option === value);
    active = index >= 0 ? index : 0;
  }

  function oninput(event: Event) {
    const digits = (event.currentTarget as HTMLInputElement).value
      .replace(/\D/g, "")
      .slice(0, 2);
    typed = digits;
    keyboardNavigation = false;
    open = true;
    active = 0;
    if (digits.length === 2) commit(Number(digits), true);
    // One digit that can only mean itself (hour 9 → 09) commits right away.
    else if (
      digits.length === 1 &&
      shown.length === 1 &&
      shown[0] === Number(digits)
    )
      commit(Number(digits), true);
  }

  function onkeydown(event: KeyboardEvent) {
    const field = event.currentTarget as HTMLInputElement;
    if (event.key === "Backspace" && field.value === "" && onback) {
      event.preventDefault();
      typed = null;
      open = false;
      onback();
    } else if (event.key === "ArrowDown" || event.key === "ArrowUp") {
      event.preventDefault();
      if (!open) {
        show();
        keyboardNavigation = true;
        return;
      }
      keyboardNavigation = true;
      const step = event.key === "ArrowDown" ? 1 : -1;
      active = Math.max(0, Math.min(shown.length - 1, active + step));
    } else if (event.key === "Enter") {
      if (!open) return;
      event.preventDefault();
      if (shown[active] !== undefined) commit(shown[active], true);
    } else if (event.key === "Escape") {
      typed = null;
      open = false;
    }
  }

  function onblur() {
    // A single typed digit still counts: 9 → 09.
    if (typed) commit(Number(typed), false);
    typed = null;
    open = false;
  }

  $effect(() => {
    if (!open) return;
    document
      .getElementById(`${id}-option-${active}`)
      ?.scrollIntoView({ block: "nearest" });
  });
</script>

<div class="time-field" class:open>
  <input
    bind:this={input}
    type="text"
    inputmode="numeric"
    autocomplete="off"
    maxlength="2"
    role="combobox"
    aria-label={label}
    aria-expanded={open}
    aria-controls={listId}
    aria-activedescendant={open && shown.length
      ? `${id}-option-${active}`
      : undefined}
    class:suggested
    {placeholder}
    {disabled}
    value={typed ?? (value === null ? "" : pad(value))}
    onfocus={(event) => {
      (event.currentTarget as HTMLInputElement).select();
      show();
    }}
    onclick={show}
    {oninput}
    {onkeydown}
    {onblur}
  />
  {#if open && shown.length}
    <ul id={listId} role="listbox" aria-label={label} use:fitMenu>
      {#each shown as option, index (option)}
        <li
          id="{id}-option-{index}"
          role="option"
          aria-selected={option === value}
          class:keyboard-active={keyboardNavigation && index === active}
          onpointerdown={(event) => {
            // Keep focus in the input; commit before blur fires.
            event.preventDefault();
            commit(option, true);
          }}
        >
          {pad(option)}
        </li>
      {/each}
    </ul>
  {/if}
</div>

<style>
  .time-field {
    position: relative;
    width: 64px;
  }
  input {
    width: 100%;
    height: var(--control-height);
    line-height: 1;
    padding: 8px 10px;
    border: 0;
    border-bottom: 3px solid var(--board);
    border-radius: 0;
    background: var(--sand);
    color: var(--text);
    font-family: var(--font-figure);
    font-size: 22px;
    font-weight: 600;
    text-align: center;
    transition:
      border-color var(--duration-fast) var(--ease-out),
      background var(--duration-fast) var(--ease-out);
  }
  input.suggested {
    color: var(--text-muted);
  }
  input:focus {
    outline: none;
    border-bottom-color: var(--gold-line);
    background: var(--paper);
    box-shadow: 0 0 0 2px var(--gold-line);
  }
  input:disabled {
    border-bottom-style: dashed;
    color: var(--text-muted);
    cursor: not-allowed;
  }
  ul:global([data-side="up"]) {
    top: auto;
    bottom: calc(100% + 4px);
  }
  ul {
    position: absolute;
    top: calc(100% + 4px);
    left: 0;
    right: 0;
    z-index: calc(var(--z-header) + 1);
    max-height: 240px;
    overflow-y: auto;
    overscroll-behavior: contain;
    margin: 0;
    padding: 4px 0;
    list-style: none;
    background: var(--paper);
    border: var(--border) solid var(--board); /* flat: no offset shadow under a menu */
    animation: drop var(--duration-base) var(--ease-out);
  }
  li {
    padding: 8px 0;
    font-family: var(--font-figure);
    font-size: 18px;
    text-align: center;
    cursor: pointer;
  }
  @media (any-hover: hover) {
    li:hover {
      background: var(--gold-pale);
      box-shadow: inset 4px 0 0 var(--gold-line);
    }
  }
  li.keyboard-active {
    outline: 2px solid var(--board);
    outline-offset: -2px;
  }
  li[aria-selected="true"] {
    font-weight: 700;
  }
  @keyframes drop {
    from {
      opacity: 0;
      transform: translateY(-4px);
    }
  }
</style>
