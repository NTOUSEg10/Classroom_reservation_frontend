<script lang="ts" generics="T extends string">
  import { tick } from "svelte";
  import Bone from "./Bone.svelte";
  // Custom dropdown (button + listbox) so the menu matches the design on every
  // platform instead of the native macOS/iOS picker.
  type Option = { value: T; label: string; hint?: string };
  let {
    label,
    options,
    value = $bindable(),
    placeholder = "請選擇",
    disabled = false,
    loading = false,
    hint,
    error,
    onchange,
  }: {
    label: string;
    options: Option[];
    value?: T;
    placeholder?: string;
    disabled?: boolean;
    /** Options still loading: keep label and hint, draw the control as a bone. */
    loading?: boolean;
    hint?: string;
    error?: string;
    onchange?: (value: T) => void;
  } = $props();

  const id = $props.id();
  const labelId = `${id}-label`;
  const buttonId = `${id}-button`;
  const listId = `${id}-list`;
  const optionId = (index: number) => `${id}-option-${index}`;

  let open = $state(false);
  let active = $state(0);
  let root: HTMLDivElement | undefined = $state();
  let button: HTMLButtonElement | undefined = $state();
  let list: HTMLUListElement | undefined = $state();

  const selectedIndex = $derived(
    options.findIndex((option) => option.value === value),
  );
  const selected = $derived(
    selectedIndex >= 0 ? options[selectedIndex] : undefined,
  );

  async function show(start = selectedIndex) {
    if (disabled || !options.length) return;
    active = start >= 0 ? start : 0;
    open = true;
    await tick();
    list?.focus();
  }
  function hide(focusButton = true) {
    open = false;
    if (focusButton) button?.focus();
  }
  function choose(index: number) {
    const option = options[index];
    if (!option) return;
    value = option.value;
    onchange?.(option.value);
    hide();
  }
  function move(index: number) {
    active = Math.max(0, Math.min(options.length - 1, index));
  }

  function buttonKey(event: KeyboardEvent) {
    if (["ArrowDown", "ArrowUp", "Enter", " "].includes(event.key)) {
      event.preventDefault();
      const fallback = event.key === "ArrowUp" ? options.length - 1 : 0;
      show(selectedIndex >= 0 ? selectedIndex : fallback);
    }
  }
  function listKey(event: KeyboardEvent) {
    switch (event.key) {
      case "ArrowDown":
        move(active + 1);
        break;
      case "ArrowUp":
        move(active - 1);
        break;
      case "Home":
        move(0);
        break;
      case "End":
        move(options.length - 1);
        break;
      case "Enter":
      case " ":
        choose(active);
        break;
      case "Escape":
        hide();
        break;
      case "Tab":
        hide(false);
        return;
      default: {
        // Type-ahead on the first character of a label.
        if (event.key.length !== 1) return;
        const key = event.key.toLowerCase();
        const order = [
          ...options.slice(active + 1),
          ...options.slice(0, active + 1),
        ];
        const match = order.find((option) =>
          option.label.toLowerCase().startsWith(key),
        );
        if (match) active = options.indexOf(match);
        break;
      }
    }
    event.preventDefault();
  }

  function outside(event: PointerEvent) {
    if (open && root && !root.contains(event.target as Node)) hide(false);
  }

  $effect(() => {
    if (!open || !list) return;
    list
      .querySelector(`#${CSS.escape(optionId(active))}`)
      ?.scrollIntoView({ block: "nearest" });
  });
</script>

<svelte:window onpointerdown={outside} />

<div class="select" class:open class:invalid={!!error} bind:this={root}>
  <span class="field-label" id={labelId}>{label}</span>
  {#if loading}
    <Bone h={44} />
  {:else}
    <div class="control">
      <button
        bind:this={button}
        id={buttonId}
        type="button"
        class="trigger"
        class:placeholder={!selected}
        {disabled}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={listId}
        aria-labelledby="{labelId} {buttonId}"
        onclick={() => (open ? hide() : show())}
        onkeydown={buttonKey}
      >
        <span class="value">{selected?.label ?? placeholder}</span>
        <svg class="caret" viewBox="0 0 12 8" aria-hidden="true"
          ><path d="M1 1.5 6 6.5 11 1.5" /></svg
        >
      </button>

      {#if open}
        <ul
          bind:this={list}
          id={listId}
          role="listbox"
          tabindex="-1"
          aria-labelledby={labelId}
          aria-activedescendant={optionId(active)}
          onkeydown={listKey}
          onblur={(event) => {
            if (!root?.contains(event.relatedTarget as Node)) hide(false);
          }}
        >
          {#each options as option, index (option.value)}
            <!-- Keyboard handled on the listbox via aria-activedescendant. -->
            <!-- svelte-ignore a11y_click_events_have_key_events -->
            <li
              id={optionId(index)}
              role="option"
              aria-selected={index === selectedIndex}
              class:active={index === active}
              onpointermove={() => (active = index)}
              onclick={() => choose(index)}
            >
              <span class="mark" aria-hidden="true"
                >{index === selectedIndex ? "✓" : ""}</span
              >
              <span class="text">
                <span>{option.label}</span>
                {#if option.hint}<span class="option-hint">{option.hint}</span
                  >{/if}
              </span>
            </li>
          {/each}
        </ul>
      {/if}
    </div>
  {/if}

  {#if error}<span class="error" role="alert">{error}</span>{:else if hint}<span
      class="hint">{hint}</span
    >{/if}
</div>

<style>
  .select {
    display: flex;
    flex-direction: column;
    gap: 6px;
    min-width: 0;
    font-size: 16px;
    font-weight: 400;
    line-height: 1.5;
  }
  .control {
    position: relative;
  }
  .trigger {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 12px;
    width: 100%;
    min-height: var(--control-height);
    padding: 8px 10px;
    border: 0;
    border-bottom: 3px solid var(--board);
    border-radius: 0;
    background: var(--sand);
    color: var(--text);
    font: inherit;
    text-align: left;
    cursor: pointer;
    transition:
      border-color var(--duration-fast) var(--ease-out),
      background var(--duration-fast) var(--ease-out);
  }
  .trigger:hover:not(:disabled) {
    background: var(--sand-deep);
  }
  .open .trigger,
  .trigger:focus-visible {
    outline: none;
    border-bottom-color: var(--gold-line);
    background: var(--paper);
  }
  .trigger:focus-visible {
    box-shadow: 0 0 0 2px var(--gold-line);
  }
  .trigger:disabled {
    opacity: 1; /* legacy app.css dims every disabled button */
    background: var(--sand-deep);
    color: var(--text-soft);
    border-bottom-style: dashed;
    cursor: not-allowed;
  }
  .placeholder .value {
    color: var(--text-muted);
  }
  .value {
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  .caret {
    flex: none;
    width: 12px;
    height: 8px;
    fill: none;
    stroke: var(--board);
    stroke-width: 2;
    transition: transform var(--duration-base) var(--ease-out);
  }
  .open .caret {
    transform: rotate(180deg);
  }
  ul {
    position: absolute;
    top: calc(100% + 4px);
    left: 0;
    right: 0;
    z-index: calc(var(--z-header) + 1);
    max-height: 280px;
    overflow-y: auto;
    margin: 0;
    padding: 4px 0;
    list-style: none;
    background: var(--paper);
    border: var(--border) solid var(--board);
    box-shadow: var(--shadow-raise);
    animation: drop var(--duration-base) var(--ease-out);
  }
  ul:focus {
    outline: none;
  }
  li {
    display: flex;
    align-items: flex-start;
    gap: 8px;
    padding: 10px 12px 10px 8px;
    cursor: pointer;
  }
  li.active {
    background: var(--gold-pale);
    box-shadow: inset 4px 0 0 var(--gold-line);
  }
  li[aria-selected="true"] {
    font-weight: 700;
  }
  .mark {
    flex: none;
    width: 16px;
    color: var(--gold-text);
    font-weight: 700;
  }
  .text {
    display: flex;
    flex-direction: column;
  }
  .option-hint {
    font-size: 13px;
    font-weight: 400;
    color: var(--text-muted);
  }
  .invalid .trigger {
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
  @keyframes drop {
    from {
      opacity: 0;
      transform: translateY(-4px);
    }
  }
</style>
