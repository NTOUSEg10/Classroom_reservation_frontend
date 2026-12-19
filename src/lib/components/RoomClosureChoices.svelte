<script lang="ts" generics="Choice extends { id: string }">
  import type { Snippet } from "svelte";

  let {
    label,
    choices,
    selected = $bindable(),
    disabled,
    children,
  }: {
    label: string;
    choices: Choice[];
    selected: string[];
    disabled: boolean;
    children: Snippet<[Choice]>;
  } = $props();
</script>

<div class="choices" role="group" aria-label={label}>
  {#each choices as choice (choice.id)}
    <label>
      <input
        type="checkbox"
        bind:group={selected}
        value={choice.id}
        {disabled}
      />
      <span>{@render children(choice)}</span>
    </label>
  {/each}
</div>

<style>
  .choices {
    display: grid;
    flex-shrink: 0;
    align-content: start;
    max-height: min(210px, 32dvh);
    overflow: auto;
    overscroll-behavior: contain;
    border: var(--border) solid var(--board);
    background: var(--sand);
  }
  label {
    display: flex;
    align-items: flex-start;
    gap: 10px;
    padding: 8px 10px;
    cursor: pointer;
  }
  label + label {
    border-top: 1px solid var(--line);
  }
  span :global(small) {
    display: block;
    margin-top: 4px;
    color: var(--text-muted);
    font-size: 13px;
  }
  input {
    width: 18px;
    height: 18px;
    flex: none;
    margin: 2px 0 0;
    accent-color: var(--board);
  }
  @media (forced-colors: none) {
    input {
      appearance: none;
      display: grid;
      place-items: center;
      border: 1px solid var(--text-muted);
      border-radius: 2px;
      background: var(--paper);
      cursor: inherit;
    }
    input:checked {
      border-color: var(--board);
      background: var(--board);
    }
    input:checked::after {
      content: "";
      width: 5px;
      height: 10px;
      border: solid var(--paper);
      border-width: 0 2px 2px 0;
      transform: translateY(-1px) rotate(45deg);
    }
  }
  input:focus-visible {
    outline: 2px solid var(--gold-line);
    outline-offset: 2px;
  }
</style>
