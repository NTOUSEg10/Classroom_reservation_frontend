<script lang="ts">
  import { onMount } from "svelte";
  import { page } from "$app/state";
  import { api, message } from "$lib/api";
  import { dateInput, taipeiISO, validateSlot } from "$lib/time";
  import type { Room, Collection, Reservation } from "$lib/types";
  import { motion } from "$lib/motion";
  import Button from "$lib/ui/Button.svelte";
  import DatePicker from "$lib/ui/DatePicker.svelte";
  import DayBar from "$lib/ui/DayBar.svelte";
  import DoorPlate from "$lib/ui/DoorPlate.svelte";
  import EmptyState from "$lib/ui/EmptyState.svelte";
  import PageTitle from "$lib/ui/PageTitle.svelte";
  import Segmented from "$lib/ui/Segmented.svelte";
  import Select from "$lib/ui/Select.svelte";
  import LoadingShape from "$lib/ui/LoadingShape.svelte";
  import ToggleChip from "$lib/ui/ToggleChip.svelte";
  import { lampForRoom } from "$lib/ui/lamps";
  import { minutesInDay, shortDate } from "$lib/ui/dates";
  import { cellTime, minutesOf, CELL_COUNT } from "$lib/ui/slots";

  type Range = { from: number; to: number; kind: "busy" | "wait" };

  let date = $state(dateInput());
  let start = $state("09:00");
  let end = $state("11:00");
  let building = $state("");
  let floor = $state("");
  let capacity = $state<number | undefined>(undefined);
  let equipment = $state<string[]>([]);
  let allRooms = $state<Room[]>([]);
  let rooms = $state<Room[]>([]);
  let schedules = $state<Record<string, Range[]>>({});
  let loading = $state(true);
  // After the first answer, later searches keep the old results on screen
  // until the new ones arrive, instead of flashing bones.
  let answered = $state(false);
  const firstLoad = $derived(loading && !answered);
  // Refresh veil: shown only if an answer takes longer than VEIL_DELAY,
  // then held for at least VEIL_HOLD so it never blinks.
  const VEIL_DELAY = 150;
  const VEIL_HOLD = 300;
  let veiled = $state(false);
  let veiledAt = 0;
  let veilTimer: ReturnType<typeof setTimeout> | undefined;
  // Bumped when results should hang in again: after a veil, or new rooms.
  let answer = $state(0);
  let error = $state("");
  let marked = $state("");
  let queried = $state({ date: dateInput(), start: "09:00", end: "11:00" });

  const times = Array.from({ length: CELL_COUNT + 1 }, (_, index) =>
    cellTime(index),
  );
  const startOptions = times
    .slice(0, -1)
    .map((time) => ({ value: time, label: time }));
  const endOptions = $derived(
    times
      .filter((time) => time > start)
      .map((time) => ({ value: time, label: time })),
  );
  const buildings = $derived([
    ...new Set(allRooms.map((room) => room.building)),
  ]);
  const buildingOptions = $derived([
    { value: "", label: "全部" },
    ...buildings.map((item) => ({ value: item, label: item })),
  ]);
  const floorOptions = $derived([
    { value: "", label: "全部" },
    ...[
      ...new Set(
        allRooms
          .filter((room) => !building || room.building === building)
          .map((room) => String(room.floor)),
      ),
    ]
      .sort((a, b) => Number(a) - Number(b) || a.localeCompare(b))
      .map((item) => ({ value: item, label: `${item}F` })),
  ]);
  const equipmentChoices = $derived([
    ...new Set(allRooms.flatMap((room) => room.equipment)),
  ]);
  const shown = $derived(
    floor ? rooms.filter((room) => String(room.floor) === floor) : rooms,
  );
  const availableCount = $derived(
    shown.filter((room) => room.available).length,
  );
  const searched = $derived({
    from: minutesOf(queried.start),
    to: minutesOf(queried.end),
  });

  let request = 0;
  onMount(() => {
    date = page.url.searchParams.get("date") || date;
    start = page.url.searchParams.get("start") || start;
    end = page.url.searchParams.get("end") || end;
    void load();
    return () => clearTimeout(veilTimer);
  });

  async function load() {
    const currentRequest = ++request;
    const snapshot = {
      date,
      start,
      end,
      building,
      capacity,
      equipment: [...equipment],
    };
    error = validateSlot(snapshot.date, snapshot.start, snapshot.end);
    if (error) {
      loading = false;
      return;
    }
    loading = true;
    clearTimeout(veilTimer);
    if (answered)
      veilTimer = setTimeout(() => {
        veiled = true;
        veiledAt = performance.now();
      }, VEIL_DELAY);
    try {
      const params = new URLSearchParams({
        start: taipeiISO(snapshot.date, snapshot.start),
        end: taipeiISO(snapshot.date, snapshot.end),
      });
      if (snapshot.building) params.set("building", snapshot.building);
      if (snapshot.capacity) params.set("capacity", String(snapshot.capacity));
      snapshot.equipment.forEach((item) => params.append("equipment", item));
      const [result, catalogue] = await Promise.all([
        api<Collection<Room>>(`/rooms/availability?${params}`),
        allRooms.length
          ? Promise.resolve({ items: allRooms })
          : api<Collection<Room>>("/rooms"),
      ]);
      // Fetch the day bars before swapping, so the page changes only once.
      const nextSchedules = await loadSchedules(result.items, snapshot.date);
      if (currentRequest !== request) return;
      if (veiled) {
        const wait = VEIL_HOLD - (performance.now() - veiledAt);
        if (wait > 0) await new Promise((done) => setTimeout(done, wait));
        if (currentRequest !== request) return;
      }
      const sameRooms =
        result.items.map((room) => room.id).join() ===
        rooms.map((room) => room.id).join();
      if (veiled || !sameRooms) answer++;
      rooms = result.items;
      allRooms = catalogue.items;
      queried = {
        date: snapshot.date,
        start: snapshot.start,
        end: snapshot.end,
      };
      schedules = nextSchedules;
    } catch (cause) {
      if (currentRequest === request) {
        rooms = [];
        error = message(cause);
      }
    } finally {
      if (currentRequest === request) {
        clearTimeout(veilTimer);
        veiled = false;
        loading = false;
        answered = true;
      }
    }
  }

  // Day bars are a hint: a failed schedule request leaves that bar empty.
  async function loadSchedules(list: Room[], day: string) {
    const params = new URLSearchParams({
      start: taipeiISO(day, "08:00"),
      end: taipeiISO(day, "22:00"),
    });
    const results = await Promise.allSettled(
      list.map((room) =>
        api<Collection<Reservation>>(`/rooms/${room.id}/schedule?${params}`),
      ),
    );
    const next: Record<string, Range[]> = {};
    results.forEach((result, index) => {
      if (result.status !== "fulfilled") return;
      next[list[index].id] = result.value.items.map((item) => ({
        from: minutesInDay(item.starts_at, day),
        to: minutesInDay(item.ends_at, day),
        kind: "busy",
      }));
    });
    return next;
  }

  function changeStart(next: string) {
    if (end <= next) {
      end = clock(Math.min(minutesOf(next) + 60, 22 * 60));
    }
    void load();
  }
  function changeBuilding() {
    floor = "";
    void load();
  }
  function toggleEquipment(item: string, on: boolean) {
    equipment = on
      ? [...equipment, item]
      : equipment.filter((value) => value !== item);
    void load();
  }
  function reset() {
    building = "";
    floor = "";
    capacity = undefined;
    equipment = [];
    void load();
  }
  const roomLink = (room: Room) =>
    `/rooms/${room.id}?${new URLSearchParams({ date: queried.date, start: queried.start, end: queried.end })}`;
  const clock = (minutes: number) =>
    `${String(Math.floor(minutes / 60)).padStart(2, "0")}:${String(Math.round(minutes % 60)).padStart(2, "0")}`;
  const busyLabel = (room: Room) => {
    const ranges = schedules[room.id];
    if (!ranges) return `${room.code} 當日占用載入中`;
    if (!ranges.length) return `${room.code} 當日 08:00–22:00 沒有已核准的借用`;
    return `${room.code} 當日已占用：${ranges
      .map((range) => `${clock(range.from)}–${clock(range.to)}`)
      .join("、")}`;
  };
</script>

<svelte:head><title>查詢教室 | 海大教室借用平台</title></svelte:head>

<PageTitle eyebrow="SEARCH・查詢教室" title="找一間空教室" />

<form
  class="filters"
  aria-label="查詢條件"
  onsubmit={(event) => {
    event.preventDefault();
    void load();
  }}
>
  <div class="filter-row">
    <div class="filter date">
      <span class="eyebrow">DATE・日期</span>
      <DatePicker bind:value={date} label="借用日期" onchange={() => load()} />
    </div>
    <div class="filter time">
      <span class="eyebrow">TIME・時段</span>
      <div class="time-pair">
        <Select
          label="開始時間"
          options={startOptions}
          bind:value={start}
          onchange={changeStart}
        />
        <span class="dash" aria-hidden="true">–</span>
        <Select
          label="結束時間"
          options={endOptions}
          bind:value={end}
          onchange={() => load()}
        />
      </div>
    </div>
    <label class="filter seats">
      <span class="eyebrow">SEATS・人數</span>
      <span class="seats-input">
        <input
          type="number"
          min="1"
          max="1000"
          inputmode="numeric"
          placeholder="不限"
          bind:value={capacity}
          onchange={() => load()}
        /><span>人以上</span>
      </span>
    </label>
  </div>
  <div class="filter-row">
    <div class="filter">
      <span class="eyebrow">BUILDING・系館</span>
      <Segmented
        label="系館"
        options={buildingOptions}
        bind:value={building}
        onchange={changeBuilding}
      />
    </div>
    {#if floorOptions.length > 2}
      <div class="filter">
        <span class="eyebrow">FLOOR・樓層</span>
        <Segmented label="樓層" options={floorOptions} bind:value={floor} />
      </div>
    {/if}
    {#if equipmentChoices.length}
      <div class="filter">
        <span class="eyebrow">EQUIPMENT・設備</span>
        <div class="chips">
          {#each equipmentChoices as item (item)}
            <ToggleChip
              label={item}
              pressed={equipment.includes(item)}
              onchange={(on) => toggleEquipment(item, on)}
            />
          {/each}
        </div>
      </div>
    {/if}
    <button class="reset" type="button" onclick={reset}>清除條件</button>
  </div>
</form>

{#if error}
  <p class="flash" role="alert">
    {error}<button type="button" onclick={() => load()}>重新查詢</button>
  </p>
{/if}

<div class="layout">
  <section class="results" aria-label="教室列表" aria-busy={loading}>
    <header class="results-head">
      <p class="count">
        符合條件 <span class="figure-unit"
          ><b class="figure">{firstLoad ? "–" : shown.length}</b><span>間</span
          ></span
        >
        {#if !firstLoad}<span class="sub"
            >其中 <b>{availableCount}</b> 間此時段可借</span
          >{/if}
      </p>
      <p class="window">
        {shortDate(queried.date)}・<span class="figure">{queried.start}</span
        >–<span class="figure">{queried.end}</span>
      </p>
    </header>

    {#if firstLoad}
      <LoadingShape kind="plate" count={3} label="正在查詢教室" />
    {:else}<div class="body">
        {#if veiled}<div class="veil" aria-hidden="true"></div>{/if}
        {#if !shown.length}
          <EmptyState
            icon="search"
            tone={error ? "error" : "plain"}
            title={error ? "目前無法取得教室資訊" : "沒有符合條件的教室"}
            body={error
              ? "請重新查詢，或稍後再試。"
              : "試著放寬樓層、設備或人數限制，或選擇其他系館。"}
          >
            {#snippet actions()}<Button variant="secondary" onclick={reset}
                >清除條件並重新查詢</Button
              >{/snippet}
          </EmptyState>
        {:else}
          <div
            class="list"
            use:motion={{ kind: "results", key: `${answer}:${floor}` }}
          >
            {#each shown as room (room.id)}
              <DoorPlate
                code={room.code}
                building={room.building}
                floor={room.floor}
                name={room.name}
                capacity={room.capacity}
                equipment={room.equipment}
                lamp={lampForRoom(room)}
                inactive={!room.active}
              >
                {#snippet timeline()}
                  <DayBar
                    ranges={schedules[room.id] ?? []}
                    selection={searched}
                    label={busyLabel(room)}
                  />
                {/snippet}
                {#snippet actions()}
                  <Button
                    variant="ghost"
                    size="sm"
                    onclick={() => (marked = room.code)}>在地圖標示</Button
                  >
                  <Button variant="primary" size="sm" href={roomLink(room)}
                    >查看與預約 →</Button
                  >
                {/snippet}
              </DoorPlate>
            {/each}
          </div>
        {/if}
      </div>
    {/if}
    <p class="note">
      借用申請需完成校園身分驗證，並由管理員審核。占用條只顯示已核准、已交付鑰匙的借用。
    </p>
  </section>

  <aside class="map" aria-label="教室位置">
    <span class="eyebrow">MAP・位置</span>
    <div class="map-slot">
      <strong>室內地圖建置中</strong>
      <p>之後在這裡顯示資工系館、電綜大樓的樓層平面圖。</p>
    </div>
    <p class="marked">
      目前標示 <b>{marked || "—"}</b>
    </p>
  </aside>
</div>

<style>
  .filters {
    display: flex;
    flex-direction: column;
    gap: 20px;
    margin-top: 24px;
    padding: 22px 24px;
    background: var(--paper);
    border: var(--border) solid var(--board);
  }
  .filter-row {
    display: flex;
    flex-wrap: wrap;
    align-items: flex-start;
    gap: 20px 32px;
  }
  .filter {
    display: flex;
    flex-direction: column;
    gap: 8px;
    min-width: 0;
  }
  .time-pair {
    display: flex;
    align-items: center;
    gap: 10px;
  }
  .time-pair :global(.select) {
    width: 116px;
  }
  .time-pair :global(.field-label) {
    position: absolute;
    width: 1px;
    height: 1px;
    overflow: hidden;
    clip: rect(0 0 0 0);
  }
  .dash {
    font-weight: 700;
  }
  .seats-input {
    display: flex;
    align-items: center;
    gap: 8px;
    font-size: 14px;
    font-weight: 700;
  }
  .seats-input input {
    width: 96px;
    height: var(--control-height);
    line-height: 1;
    padding: 6px 10px;
    border: 0;
    border-bottom: 3px solid var(--board);
    border-radius: 0;
    background: var(--sand);
    font-family: var(--font-figure);
    font-size: 24px;
    font-weight: 700;
  }
  .seats-input input::placeholder {
    font-family: var(--font-body);
    font-size: 16px;
    font-weight: 400;
    color: var(--text-muted);
  }
  .seats-input input:focus {
    outline: none;
    border-bottom-color: var(--gold-line);
    background: var(--paper);
    box-shadow: 0 0 0 2px var(--gold-line);
  }
  .chips {
    display: flex;
    flex-wrap: wrap;
    gap: 8px;
  }
  .reset {
    align-self: flex-end;
    min-height: var(--control-height);
    margin-left: auto;
    border: 0;
    background: transparent;
    color: var(--text-soft);
    font: inherit;
    font-size: 14px;
    font-weight: 700;
    text-decoration: underline;
    text-underline-offset: 4px;
    cursor: pointer;
  }
  .flash {
    display: flex;
    align-items: center;
    gap: 12px;
    margin: 20px 0 0;
    padding: 12px 16px;
    background: var(--lamp-busy-halo);
    color: var(--lamp-busy-text);
    border-left: 4px solid var(--lamp-busy);
    font-weight: 700;
  }
  .flash button {
    margin-left: auto;
    border: 1px solid currentColor;
    border-radius: var(--radius);
    background: var(--paper);
    color: inherit;
    font: inherit;
    padding: 4px 12px;
    cursor: pointer;
  }
  .layout {
    display: grid;
    grid-template-columns: minmax(0, 1fr) 320px;
    gap: 32px;
    margin-top: 32px;
    align-items: start;
  }
  .results-head {
    display: flex;
    flex-wrap: wrap;
    align-items: baseline;
    justify-content: space-between;
    gap: 8px 16px;
    margin-bottom: 16px;
    padding-bottom: 10px;
    border-bottom: var(--border) solid var(--board);
  }
  .count {
    display: flex;
    align-items: baseline;
    gap: 10px;
    margin: 0;
    font-weight: 700;
  }
  .count .figure {
    font-size: 36px;
  }
  .count .sub {
    font-size: 14px;
    color: var(--text-soft);
  }
  .window {
    margin: 0;
    font-weight: 700;
    color: var(--text-soft);
  }
  .window .figure {
    font-size: 20px;
    color: var(--text);
  }
  /* Refresh veil: old results stay put under a see-through bone layer. */
  .body {
    position: relative;
  }
  .veil {
    position: absolute;
    inset: -4px;
    z-index: 2;
    background: linear-gradient(
      100deg,
      rgb(243 238 228 / 0.55) 30%,
      rgb(255 255 255 / 0.75) 50%,
      rgb(243 238 228 / 0.55) 70%
    );
    background-size: 300% 100%;
    animation:
      veil-in var(--duration-base) var(--ease-out) both,
      veil-shine 1.4s linear infinite;
  }
  @keyframes veil-in {
    from {
      opacity: 0;
    }
  }
  @keyframes veil-shine {
    from {
      background-position: 100% 0;
    }
    to {
      background-position: 0 0;
    }
  }
  @media (prefers-reduced-motion: reduce) {
    .veil {
      animation: none;
    }
  }
  .list {
    display: flex;
    flex-direction: column;
    gap: 16px;
  }
  .note {
    margin: 20px 0 0;
    font-size: 13px;
    color: var(--text-muted);
  }
  .map {
    position: sticky;
    top: calc(var(--header-height) + 24px);
    display: flex;
    flex-direction: column;
    gap: 10px;
  }
  .map-slot {
    display: flex;
    flex-direction: column;
    justify-content: center;
    gap: 6px;
    min-height: 360px;
    padding: 24px;
    border: var(--border) dashed var(--board-line);
    background:
      repeating-linear-gradient(
        0deg,
        transparent 0 23px,
        var(--sand-deep) 23px 24px
      ),
      repeating-linear-gradient(
        90deg,
        var(--paper) 0 23px,
        var(--sand-deep) 23px 24px
      );
    text-align: center;
  }
  .map-slot strong {
    font-size: 18px;
  }
  .map-slot p {
    margin: 0;
    font-size: 14px;
    color: var(--text-soft);
  }
  .marked {
    margin: 0;
    font-size: 14px;
    color: var(--text-soft);
  }
  .marked b {
    font-family: var(--font-figure);
    font-size: 20px;
    color: var(--text);
  }
</style>
