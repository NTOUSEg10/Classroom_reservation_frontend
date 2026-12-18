<script lang="ts">
  import { untrack } from "svelte";
  import Button from "./Button.svelte";
  import Select from "./Select.svelte";
  import type { ReservationRoomFilters } from "./reservationRoomFilters";

  let {
    filters,
    buildings,
    disabled = false,
    onapply,
  }: {
    filters: ReservationRoomFilters;
    buildings: string[];
    disabled?: boolean;
    onapply: (filters: ReservationRoomFilters) => void;
  } = $props();

  const initial = untrack(() => filters);
  let building = $state(initial.building);
  let roomQuery = $state(initial.roomQuery);
  const options = $derived([
    { value: "", label: "所有系館" },
    ...[...new Set([...buildings, filters.building].filter(Boolean))].map(
      (value) => ({ value, label: value }),
    ),
  ]);

  function apply() {
    roomQuery = roomQuery.trim();
    onapply({ building, roomQuery });
  }

  function clear() {
    building = "";
    roomQuery = "";
    apply();
  }
</script>

<form
  class="room-filters"
  onsubmit={(event) => {
    event.preventDefault();
    apply();
  }}
>
  <div class="building-filter">
    <Select label="系館" {options} bind:value={building} {disabled} />
  </div>
  <label class="room-query">
    <span>教室名稱或代碼</span>
    <input
      type="search"
      placeholder="例如 INS201"
      maxlength="120"
      bind:value={roomQuery}
      {disabled}
    />
  </label>
  <div class="filter-actions">
    <Button type="submit" variant="primary" {disabled}>套用篩選</Button>
    {#if building || roomQuery || filters.building || filters.roomQuery}
      <Button variant="secondary" {disabled} onclick={clear}>清除篩選</Button>
    {/if}
  </div>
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
    color: var(--text-soft);
    font-weight: 700;
  }
  .room-query input {
    width: 100%;
    height: var(--control-height);
    padding: 0 10px;
    border: var(--border) solid var(--board);
    background: var(--paper);
    color: var(--text);
  }
  .filter-actions {
    display: flex;
    flex-wrap: wrap;
    gap: 8px;
  }
</style>
