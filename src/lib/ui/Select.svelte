<script lang="ts" generics="T extends string">
  import Hint from "./Hint.svelte";
  import { tick } from "svelte";
  import Bone from "./Bone.svelte";
  import { fitMenu } from "./menu";
  import {
    filterSelectOptions,
    toggleSelectValue,
    type SelectOption,
  } from "./select-options";
  // Custom dropdown (button + listbox) so the menu matches the design on every
  // platform instead of the native macOS/iOS picker.
  let {
    label,
    options,
    value = $bindable(),
    selectedValues = $bindable(),
    placeholder = "請選擇",
    disabled = false,
    loading = false,
    suggested = false,
    searchable = false,
    visibleRows,
    menuMinWidth,
    plain = false,
    searchPlaceholder = "輸入以搜尋",
    onsearch,
    searching = false,
    emptyText = "沒有選項",
    hint,
    error,
    onchange,
  }: {
    label: string;
    options: SelectOption<T>[];
    value?: T;
    /** Pass an array to let the user select several options without closing the menu. */
    selectedValues?: T[];
    placeholder?: string;
    disabled?: boolean;
    /** Options still loading: keep label and hint, draw the control as a bone. */
    loading?: boolean;
    /** Value filled in for the user, not picked by them: drawn lighter. */
    suggested?: boolean;
    /** Text and caret only, no field box or underline: for a bar that
     * already draws its own line (e.g. beside tabs). */
    plain?: boolean;
    /** Show a search box above the options (matches label, hint, keywords). */
    searchable?: boolean;
    /** Fix the option list height, including when a search finds fewer rows. */
    visibleRows?: number;
    /** Expand the floating menu when the trigger sits in a narrow dialog column. */
    menuMinWidth?: number;
    searchPlaceholder?: string;
    /** Search done by the host (e.g. on the server): called with each
     * query, including "" on open; `options` are then shown as given. */
    onsearch?: (query: string) => void;
    /** The host's search is under way. */
    searching?: boolean;
    /** Shown when there is nothing to list and no query. */
    emptyText?: string;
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
  let keyboardNavigation = $state(false);
  let root: HTMLDivElement | undefined = $state();
  let button: HTMLButtonElement | undefined = $state();
  let list: HTMLUListElement | undefined = $state();
  let search: HTMLInputElement | undefined = $state();
  let query = $state("");

  // Options on show: all of them, or those the search matches.
  const shown = $derived(
    searchable && !onsearch && query.trim()
      ? filterSelectOptions(options, query)
      : options,
  );
  const selectedIndex = $derived(
    shown.findIndex((option) => isSelected(option.value)),
  );
  const selected = $derived(options.find((option) => option.value === value));
  const displayValue = $derived(
    selectedValues === undefined
      ? selected?.label
      : selectedValues.length
        ? `已選 ${selectedValues.length} 項`
        : undefined,
  );

  function isSelected(option: T) {
    return selectedValues?.includes(option) ?? option === value;
  }

  async function show(start?: number, byKeyboard = false) {
    if (disabled || (!options.length && !onsearch)) return;
    query = "";
    onsearch?.("");
    await tick();
    const at = start ?? selectedIndex;
    active = at >= 0 ? at : 0;
    keyboardNavigation = byKeyboard;
    open = true;
    await tick();
    (searchable ? search : list)?.focus();
  }
  function hide(focusButton = true) {
    open = false;
    query = "";
    if (focusButton) button?.focus();
  }
  function choose(index: number) {
    const option = shown[index];
    if (!option) return;
    if (selectedValues !== undefined) {
      selectedValues = toggleSelectValue(selectedValues, option.value);
      return;
    }
    value = option.value;
    onchange?.(option.value);
    hide();
  }
  function move(index: number) {
    keyboardNavigation = true;
    active = Math.max(0, Math.min(shown.length - 1, index));
  }
  function searchKey(event: KeyboardEvent) {
    if (event.isComposing) return;
    // Typing goes into the box; only list keys are taken over.
    if (event.key === "Home" || event.key === "End" || event.key === " ")
      return;
    if (event.key.length === 1) return;
    listKey(event);
  }

  function buttonKey(event: KeyboardEvent) {
    if (["ArrowDown", "ArrowUp", "Enter", " "].includes(event.key)) {
      event.preventDefault();
      const fallback = event.key === "ArrowUp" ? options.length - 1 : 0;
      show(selectedIndex >= 0 ? selectedIndex : fallback, true);
    } else if (searchable && event.key.length === 1 && event.key !== " ") {
      // Start typing on the closed control: open and search for it.
      event.preventDefault();
      const key = event.key;
      void show(0).then(() => {
        query = key;
        onsearch?.(key);
      });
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
        move(shown.length - 1);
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
          ...shown.slice(active + 1),
          ...shown.slice(0, active + 1),
        ];
        const match = order.find((option) =>
          option.label.toLowerCase().startsWith(key),
        );
        if (match) move(shown.indexOf(match));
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

<div
  class="select"
  class:open
  class:plain
  class:invalid={!!error}
  bind:this={root}
>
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
        class:placeholder={!displayValue || suggested}
        {disabled}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={listId}
        aria-labelledby="{labelId} {buttonId}"
        onclick={() => (open ? hide() : show())}
        onkeydown={buttonKey}
      >
        <span class="value">{displayValue ?? placeholder}</span>
        <svg class="caret" viewBox="0 0 12 8" aria-hidden="true"
          ><path d="M1 1.5 6 6.5 11 1.5" /></svg
        >
      </button>

      {#if open}
        <div class="pop" use:fitMenu={menuMinWidth}>
          {#if searchable}
            <input
              bind:this={search}
              bind:value={query}
              class="search"
              type="search"
              role="combobox"
              autocomplete="off"
              placeholder={searchPlaceholder}
              aria-label="搜尋{label}"
              aria-expanded="true"
              aria-controls={listId}
              aria-autocomplete="list"
              aria-activedescendant={shown.length
                ? optionId(active)
                : undefined}
              oninput={() => {
                active = 0;
                keyboardNavigation = false;
                onsearch?.(query);
              }}
              onkeydown={searchKey}
              onblur={(event) => {
                if (!root?.contains(event.relatedTarget as Node)) hide(false);
              }}
            />
          {/if}
          <ul
            bind:this={list}
            id={listId}
            role="listbox"
            aria-multiselectable={selectedValues !== undefined
              ? true
              : undefined}
            class:fixed-rows={visibleRows !== undefined}
            style:--visible-rows={visibleRows}
            tabindex="-1"
            aria-labelledby={labelId}
            aria-activedescendant={searchable || !shown.length
              ? undefined
              : optionId(active)}
            onkeydown={listKey}
            onblur={(event) => {
              if (!root?.contains(event.relatedTarget as Node)) hide(false);
            }}
          >
            {#each shown as option, index (option.value)}
              <!-- Keyboard handled on the listbox via aria-activedescendant. -->
              <!-- svelte-ignore a11y_click_events_have_key_events -->
              <li
                id={optionId(index)}
                role="option"
                aria-selected={isSelected(option.value)}
                class:keyboard-active={keyboardNavigation && index === active}
                onpointermove={() => {
                  active = index;
                  keyboardNavigation = false;
                }}
                onpointerdown={(event) => event.preventDefault()}
                onclick={() => choose(index)}
              >
                <span class="mark" aria-hidden="true"
                  >{isSelected(option.value) ? "✓" : ""}</span
                >
                <span class="text">
                  <span class="option-label">{option.label}</span>
                  {#if option.hint}<span class="option-hint" title={option.hint}
                      >{option.hint}</span
                    >{/if}
                </span>
              </li>
            {:else}
              <li class="none" role="presentation">
                {searching
                  ? "搜尋中…"
                  : query.trim()
                    ? `找不到「${query.trim()}」`
                    : emptyText}
              </li>
            {/each}
          </ul>
        </div>
      {/if}
    </div>
  {/if}

  {#if error}<span class="error" role="alert">{error}</span>{:else if hint}<Hint
      >{hint}</Hint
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
  /* Plain: reads as a text link with a caret. */
  .plain .trigger {
    width: auto;
    gap: 8px;
    padding: 8px 6px;
    border-bottom: 0;
    background: transparent;
    font-weight: 700;
  }
  .plain .trigger:hover:not(:disabled),
  .plain.open .trigger {
    background: var(--sand-deep);
  }
  .plain .trigger:focus-visible {
    background: transparent;
    box-shadow: none;
    outline: 3px solid var(--gold-line);
    outline-offset: 2px;
  }
  .plain .pop {
    left: auto;
    right: 0;
    min-width: 240px;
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
  .pop {
    position: absolute;
    top: calc(100% + 4px);
    left: 0;
    right: 0;
    z-index: calc(var(--z-header) + 1);
    min-width: 220px;
    background: var(--paper);
    border: var(--border) solid var(--board); /* flat: no offset shadow under a menu */
    animation: drop var(--duration-base) var(--ease-out);
  }
  .pop:global(:popover-open) {
    display: flex;
    flex-direction: column;
  }
  .pop:global(:popover-open) .search {
    flex: none;
  }
  .pop:global([data-side="up"]) {
    top: auto;
    bottom: calc(100% + 4px);
    display: flex;
    flex-direction: column;
  }
  .pop:global([data-side="up"]) ul {
    flex: 1;
    min-height: 0;
  }
  .search {
    display: block;
    width: 100%;
    height: var(--control-height);
    padding: 8px 12px;
    border: 0;
    border-bottom: 1px solid var(--line-strong);
    border-radius: 0;
    background: var(--sand);
    color: var(--text);
    font: inherit;
  }
  .search:focus {
    outline: none;
    background: var(--paper);
    box-shadow: inset 0 -3px 0 var(--gold-line);
  }
  ul {
    min-height: 0;
    max-height: 280px;
    overflow-y: auto;
    overscroll-behavior: contain;
    margin: 0;
    padding: 4px 0;
    list-style: none;
  }
  ul.fixed-rows {
    height: calc(var(--visible-rows) * var(--control-height));
    max-height: none;
    padding-block: 0;
  }
  li.none {
    padding: 10px 12px;
    color: var(--text-muted);
    cursor: default;
  }
  ul:focus {
    outline: none;
  }
  /* One line per option, so every row is the same height. */
  li {
    display: flex;
    align-items: center;
    gap: 8px;
    height: var(--control-height);
    padding: 0 12px 0 8px;
    cursor: pointer;
  }
  @media (any-hover: hover) {
    li[role="option"]:hover {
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
  .mark {
    flex: none;
    width: 16px;
    color: var(--gold-text);
    font-weight: 700;
  }
  .text {
    display: flex;
    flex: 1;
    align-items: baseline;
    gap: 12px;
    min-width: 0;
    white-space: nowrap;
  }
  /* The label is what is picked: it keeps its width, and the hint gives
     way (ellipsis) when the list is narrow. */
  .option-label {
    flex: none;
    max-width: 100%;
    overflow: hidden;
    text-overflow: ellipsis;
  }
  .option-hint {
    flex: 0 1 auto;
    min-width: 0;
    overflow: hidden;
    text-overflow: ellipsis;
    margin-left: auto;
    font-family: var(--font-figure);
    letter-spacing: 0.04em;
    font-size: 14px;
    font-weight: 400;
    color: var(--text-muted);
  }
  .invalid .trigger {
    border-bottom-color: var(--danger);
  }
  /* Marked by a form check (tip.ts). */
  .trigger:global([aria-invalid="true"]) {
    border-bottom-color: var(--danger);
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
