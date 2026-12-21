<script lang="ts">
  import { onDestroy, untrack, type Snippet } from "svelte";
  import Icon from "#lib/components/Icon.svelte";
  import { buildingOptions } from "./buildings";
  import Button from "./Button.svelte";
  import Select from "./Select.svelte";
  import type { ReservationRoomFilters } from "./reservationRoomFilters";

  let {
    filters,
    buildings,
    rooms = [],
    disabled = false,
    controls,
    extraActive = false,
    onapply,
    onclear,
  }: {
    filters: ReservationRoomFilters;
    buildings: string[];
    /** Rooms to read each building's code from (ECG109 → ECG). */
    rooms?: { building: string; code: string }[];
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
    ...buildingOptions(rooms, [...buildings, filters.building]),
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
      searchable
      searchPlaceholder="搜尋系館或代號"
      {options}
      bind:value={building}
      onchange={() => apply(filters.roomQuery)}
      {disabled}
    />
  </div>
  <label class="room-query">
    <span class="field-label">教室名稱或代碼</span>
    <span class="search-control">
      <span class="search-icon"><Icon name="search" size={16} /></span>
      <input
        type="search"
        placeholder="例如 INS201"
        maxlength="120"
        value={roomQuery}
        oninput={(event) => search(event.currentTarget.value)}
        {disabled}
      />
    </span>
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
    padding: 8px 10px 8px 34px;
    border: 0;
    border-bottom: 3px solid var(--board);
    border-radius: 0;
    background: var(--sand);
    color: var(--text);
    font: inherit;
    transition:
      border-color var(--duration-fast) var(--ease-out),
      background var(--duration-fast) var(--ease-out);
  }
  .search-control {
    position: relative;
  }
  .search-icon {
    position: absolute;
    inset-inline-start: 10px;
    top: 50%;
    transform: translateY(-50%);
    display: flex;
    color: var(--text-muted);
    pointer-events: none;
  }
  .room-query input:hover:not(:disabled) {
    background: var(--sand-deep);
  }
  .room-query input:focus {
    outline: none;
    border-bottom-color: var(--gold-line);
    background: var(--paper);
    box-shadow: 0 0 0 2px var(--gold-line);
  }
</style>
