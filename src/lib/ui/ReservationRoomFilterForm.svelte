<script lang="ts">
  import { onDestroy, untrack, type Snippet } from "svelte";
  import Button from "./Button.svelte";
  import Select from "./Select.svelte";
  import type { ReservationRoomFilters } from "./reservationRoomFilters";

  let {
    filters,
    buildings,
    disabled = false,
    controls,
    extraActive = false,
    onapply,
    onclear,
  }: {
    filters: ReservationRoomFilters;
    buildings: string[];
    disabled?: boolean;
    controls?: Snippet;
    extraActive?: boolean;
    onapply: (filters: ReservationRoomFilters) => void;
    onclear?: () => void;
  } = $props();

  const initial = untrack(() => filters);
  let building = $state(initial.building);
  let roomQuery = $state(initial.roomQuery);
  let searchTimer: ReturnType<typeof setTimeout> | undefined;
  const options = $derived([
    { value: "", label: "所有系館" },
    ...[...new Set([...buildings, filters.building].filter(Boolean))].map(
      (value) => ({ value, label: value }),
    ),
  ]);

  function apply(query: string) {
    if (building !== filters.building || query !== filters.roomQuery)
      onapply({ building, roomQuery: query });
  }

  function search(text: string) {
    roomQuery = text;
    clearTimeout(searchTimer);
    searchTimer = setTimeout(applySearch, 300);
  }

  function applySearch() {
    clearTimeout(searchTimer);
    apply(roomQuery.trim());
  }

  function clear() {
    building = "";
    roomQuery = "";
    clearTimeout(searchTimer);
    if (onclear) onclear();
    else apply("");
  }

  onDestroy(() => clearTimeout(searchTimer));
</script>

<form
  class="room-filters"
  onsubmit={(event) => {
    event.preventDefault();
    applySearch();
  }}
>
  <div class="building-filter">
    <Select
      label="系館"
      {options}
      bind:value={building}
      onchange={() => apply(filters.roomQuery)}
      {disabled}
    />
  </div>
  <label class="room-query">
    <span class="field-label">教室名稱或代碼</span>
    <input
      type="search"
      placeholder="例如 INS201"
      maxlength="120"
      value={roomQuery}
      oninput={(event) => search(event.currentTarget.value)}
      {disabled}
    />
  </label>
  {@render controls?.()}
  {#if extraActive || building || roomQuery || filters.building || filters.roomQuery}
    <Button variant="secondary" {disabled} onclick={clear}>清除篩選</Button>
  {/if}
</form>

<style>
  .room-filters {
    display: flex;
    flex-wrap: wrap;
    align-items: end;
    gap: 10px;
    flex: 1 1 auto;
  }
  .building-filter,
  .room-query {
    min-width: 120px;
    flex: 1 1 140px;
    max-width: 212px;
  }
  .room-query {
    display: grid;
    gap: 6px;
  }
  .room-query input {
    width: 100%;
    height: var(--control-height);
    padding: 0 10px;
    border: var(--border) solid var(--board);
    background: var(--paper);
    color: var(--text);
  }
</style>
