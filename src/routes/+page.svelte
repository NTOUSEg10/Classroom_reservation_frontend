<script lang="ts">
  import { floorLabel } from "#lib/floor.ts";
  import Stepper from "#lib/ui/Stepper.svelte";
  import { onMount, untrack } from "svelte";
  import { page } from "$app/state";
  import { api, message, session } from "#lib/api.ts";
  import { recall, remember } from "#lib/recall.ts";
  import { matchesRoom, parseHeadcount } from "#lib/roomFilter.ts";
  import { cacheDay, cachedFor, type DayCache } from "#lib/dayBars.ts";
  import {
    dateInput,
    defaultWindow,
    taipeiISO,
    todayClosed,
    validateSlot,
  } from "#lib/time.ts";
  import { showToast } from "#lib/ui/toast.ts";
  import type { Room, Collection, RoomSchedule } from "#lib/types.ts";
  import { motion } from "#lib/motion.ts";
  import Button from "#lib/ui/Button.svelte";
  import Icon from "#lib/components/Icon.svelte";
  import DatePicker from "#lib/ui/DatePicker.svelte";
  import DayBar from "#lib/ui/DayBar.svelte";
  import DoorPlate from "#lib/ui/DoorPlate.svelte";
  import EmptyState from "#lib/ui/EmptyState.svelte";
  import PageTitle from "#lib/ui/PageTitle.svelte";
  import Select from "#lib/ui/Select.svelte";
  import LoadingShape from "#lib/ui/LoadingShape.svelte";
  import ToggleChip from "#lib/ui/ToggleChip.svelte";
  import { lampForRoom } from "#lib/ui/lamps.ts";
  import { minutesInDay, nowMinutes, shortDate } from "#lib/ui/dates.ts";
  import {
    DAY_END,
    DAY_START,
    MIN_LENGTH,
    clockOf,
    minutesOf,
  } from "#lib/ui/slots.ts";
  import TimeRange from "#lib/ui/TimeRange.svelte";
  import PeriodPicker from "#lib/ui/PeriodPicker.svelte";
  import { buildingCode } from "#lib/ui/buildings.ts";
  import CampusMap from "#lib/map/CampusMap.svelte";
  import { refOfRoom } from "#lib/map/campus.ts";
  import { loadCampus } from "#lib/map/data.ts";
  import Pager from "#lib/ui/Pager.svelte";
  import RefreshButton from "#lib/ui/RefreshButton.svelte";
  import RefreshVeil from "#lib/ui/RefreshVeil.svelte";
  import { autoRefresh, same, splitFresh } from "#lib/refresh.ts";
  import {
    PAGE_SIZES,
    clampOffset,
    fitRows,
    skeletonRows,
    turnPage,
    saveSize,
    savedSize,
  } from "#lib/ui/paging.ts";

  type Range = { from: number; to: number; kind: "busy" | "wait" };
  // Only the window goes to the API; 系館、人數、設備、樓層 filter here.
  type Query = { date: string; start: string; end: string };

  // Until the user picks a time, the window follows the clock.
  const initial = defaultWindow();
  let date = $state(initial.date);
  let start = $state(initial.start);
  let end = $state(initial.end);
  // Only a time the user picked (or opened via a link) goes to the room page.
  let timeChosen = $state(false);
  let now = $state(nowMinutes());
  const isToday = $derived(date === dateInput());
  // Same rule as the room page: a slot that started over 5 minutes ago is past.
  const isPast = (time: string) => isToday && minutesOf(time) < now - 5;
  let building = $state("");
  let periods: PeriodPicker | undefined = $state();
  let periodNote = $state("");
  let adoptPeriods = $state(false);
  let periodApplied = $state(false);
  let floor = $state("");
  let capacity = $state<number | undefined>(undefined);
  let equipment = $state<string[]>([]);
  // Every active room for the window asked (the API filters nothing), and
  // the last such list that came, kept for the filters and map on an error.
  let rooms = $state<Room[]>([]);
  let allRooms = $state<Room[]>([]);
  // Per room: its day's ranges, or null when that request failed (the bar
  // says so instead of looking free); no entry while it is still loading.
  type Schedules = Record<string, Range[] | null>;
  let schedules = $state<Schedules>({});
  // The last day bar request that came back (see dayBars.ts).
  let dayCache: DayCache<RoomSchedule> = null;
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
  let error = $state(""); // the query failed: shown in the results area
  let slotError = $state(""); // the window itself is invalid: shown under 時段
  let marked = $state("");
  let queried = $state({ ...initial });
  // The last query answered, asked again in the background every 30s.
  let lastQuery: Query | null = null;
  // A background answer with rooms coming or going waits for the user.
  let pending = $state<{
    rooms: Room[];
    schedules: Schedules;
    count: number;
  } | null>(null);

  // Today, no start that is already over; once nothing is left, any time.
  const earliest = $derived(
    isToday && now - 5 <= DAY_END - MIN_LENGTH ? now - 5 : DAY_START,
  );
  const buildings = $derived([
    ...new Set(allRooms.map((room) => room.building)),
  ]);
  const buildingOptions = $derived([
    { value: "", label: "全部系館" },
    ...buildings.map((item) => {
      const code = buildingCode(
        item,
        allRooms.filter((room) => room.building === item).map((r) => r.code),
      );
      return { value: item, label: item, hint: code, keywords: code };
    }),
  ]);
  const floorOptions = $derived([
    { value: "", label: "全部樓層" },
    ...[
      ...new Set(
        allRooms
          .filter((room) => !building || room.building === building)
          .map((room) => String(room.floor)),
      ),
    ]
      .sort((a, b) => Number(a) - Number(b) || a.localeCompare(b))
      .map((item) => ({ value: item, label: floorLabel(item) })),
  ]);
  // The usual equipment shows in the row; 冷氣 and any other tag the rooms
  // carry (classroom kinds such as 視聽教室) sit in a floating panel behind
  // 更多, so the row never changes. The button counts the ones chosen there.
  const BASE_EQUIPMENT = ["投影機", "麥克風", "白板"];
  const moreEquipment = $derived([
    "冷氣",
    ...[...new Set(allRooms.flatMap((room) => room.equipment))]
      .filter((item) => item !== "冷氣" && !BASE_EQUIPMENT.includes(item))
      .sort((a, b) => a.localeCompare(b, "zh-Hant")),
  ]);
  let equipmentOpen = $state(false);
  let moreBox = $state<HTMLElement>();
  // Opens leftward from the button; on a narrow screen it slides back
  // inside the window (8px clear of either edge).
  let morePanel = $state<HTMLElement>();
  let moreShift = $state(0);
  $effect(() => {
    const panel = morePanel;
    moreShift = 0;
    if (!panel) return;
    const box = panel.getBoundingClientRect();
    const room = document.documentElement.clientWidth - 8;
    if (box.left < 8) moreShift = 8 - box.left;
    else if (box.right > room) moreShift = room - box.right;
  });
  const moreChosen = $derived(
    moreEquipment.filter((item) => equipment.includes(item)).length,
  );
  $effect(() => {
    if (!equipmentOpen) return;
    const away = (event: PointerEvent) => {
      if (!moreBox?.contains(event.target as Node)) equipmentOpen = false;
    };
    const key = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      equipmentOpen = false;
      // Back to the button that opened it, for keyboard users.
      moreBox?.querySelector<HTMLElement>(".more-chip")?.focus();
    };
    window.addEventListener("pointerdown", away, true);
    window.addEventListener("keydown", key);
    return () => {
      window.removeEventListener("pointerdown", away, true);
      window.removeEventListener("keydown", key);
    };
  });
  // Rooms whose capacity the school has not given match any head count;
  // with a count set they stay out unless asked for, or they swamp the list.
  let unknownSeats = $state(false);
  const seatsUnknown = (room: Room) => !!capacity && room.capacity == null;
  const matched = $derived(
    rooms.filter((room) =>
      matchesRoom(room, { building, capacity, equipment }),
    ),
  );
  const unknownCount = $derived(matched.filter(seatsUnknown).length);
  // On the list with the filters set now (the background round asks too).
  const listed = (room: Room) =>
    matchesRoom(room, { building, capacity, equipment }) &&
    (!floor || String(room.floor) === floor) &&
    (unknownSeats || !seatsUnknown(room));
  const shown = $derived(rooms.filter(listed));
  // The plates hang in again only when the rooms listed change, so a
  // filter step that keeps the same rooms does not replay the motion.
  const shownKey = $derived(shown.map((room) => room.id).join());
  // Results paged here (the room list comes whole); a new answer or any
  // filter starts again at the first page.
  const SIZE_KEY = "search-page-size";
  let limit = $state(savedSize(SIZE_KEY, PAGE_SIZES, 10));
  let offset = $state(0);
  $effect.pre(() => {
    void answer;
    void floor;
    void unknownSeats;
    void building;
    void capacity;
    void equipment;
    offset = 0;
  });
  const pageStart = $derived(clampOffset(offset, limit, shown.length));
  const pageRooms = $derived(shown.slice(pageStart, pageStart + limit));
  // Fewer rooms than the smallest page: no pager at all.
  const paged = $derived(shown.length > PAGE_SIZES[0]);
  const availableCount = $derived(
    shown.filter((room) => room.available).length,
  );
  // The answer on screen is for a window that has started meanwhile.
  const queriedPast = $derived(
    queried.date === dateInput() && minutesOf(queried.start) < now - 5,
  );
  const searched = $derived({
    from: minutesOf(queried.start),
    to: minutesOf(queried.end),
  });

  let request = 0;
  onMount(() => {
    date = page.url.searchParams.get("date") || date;
    capacity = parseHeadcount(page.url.searchParams.get("people"));
    const linkedStart = page.url.searchParams.get("start");
    const linkedEnd = page.url.searchParams.get("end");
    if (linkedStart && linkedEnd) {
      adoptPeriods = page.url.searchParams.get("by") === "period";
      start = linkedStart;
      end = linkedEnd;
      timeChosen = true;
    }
    void load();
    loadCampus().then(
      (data) =>
        (mapRefs = new Set(
          data.buildings.flatMap((item) => (item.ref ? [item.ref] : [])),
        )),
      () => {},
    );
    const tick = setInterval(() => (now = nowMinutes()), 60_000);
    const stopRefresh = autoRefresh(refresh);
    return () => {
      clearTimeout(veilTimer);
      clearTimeout(timeTimer);
      clearInterval(tick);
      stopRefresh();
    };
  });

  function availabilityPath(query: Query) {
    const params = new URLSearchParams({
      start: taipeiISO(query.date, query.start),
      end: taipeiISO(query.date, query.end),
    });
    return `/rooms/availability?${params}`;
  }

  // The first slot still open: later today, else tomorrow from opening.
  function jumpAhead() {
    const fresh = defaultWindow();
    periods?.clear();
    date = fresh.date;
    start = fresh.start;
    end = fresh.end;
    timeChosen = false;
  }

  // Remembered answers (memory only) belong to whoever is signed in.
  type Answer = { rooms: Room[]; schedules: Schedules };
  const viewer = () => $session?.user.id ?? "guest";

  // fresh: ask for the day bars again even when they are for this day
  // (the refresh button, a retry).
  async function load({ fresh = false } = {}) {
    clearTimeout(timeTimer);
    // A window already started (an old link, a late visit) moves forward.
    if (date < dateInput() || isPast(start) || (isToday && todayClosed())) {
      jumpAhead();
      showToast(`原本的時段已過，已改查 ${shortDate(date)} ${start}–${end}`);
    }
    const currentRequest = ++request;
    pending = null;
    const snapshot: Query = { date, start, end };
    slotError = validateSlot(snapshot.date, snapshot.start, snapshot.end);
    if (slotError) {
      loading = false;
      return;
    }
    error = "";
    // Back on the page with a query answered before: its rooms at once, and
    // the fresh answer goes in like a background round.
    // Untracked: load may run inside an effect that must not rerun on these.
    const kept = untrack(() => {
      const kept = answered
        ? undefined
        : recall<Answer>(viewer(), availabilityPath(snapshot));
      if (kept) {
        ({ rooms, schedules } = kept);
        allRooms = kept.rooms;
        queried = {
          date: snapshot.date,
          start: snapshot.start,
          end: snapshot.end,
        };
        lastQuery = snapshot;
        answered = true;
        loading = false;
      }
      return kept;
    });
    if (kept) {
      void refresh().catch(() => {});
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
      // The day bars come with the rooms, so the page changes only once.
      const sameDay = !fresh && dayCache?.day === snapshot.date;
      const [result, fetched] = await Promise.all([
        api<Collection<Room>>(availabilityPath(snapshot)),
        sameDay ? null : fetchSchedules(snapshot.date),
      ]);
      // A room the kept day does not hold asks for the day again: under
      // the veil, never an old, empty or failed bar.
      const kept = sameDay
        ? cachedFor(dayCache, snapshot.date, result.items)
        : null;
      const asked = kept
        ? null
        : sameDay
          ? await fetchSchedules(snapshot.date)
          : fetched;
      const nextSchedules = toSchedules(
        result.items,
        kept ?? asked,
        snapshot.date,
      );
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
      allRooms = result.items;
      queried = { ...snapshot };
      schedules = nextSchedules;
      if (!kept) dayCache = cacheDay(snapshot.date, asked);
      lastQuery = snapshot;
      remember(viewer(), availabilityPath(snapshot), {
        rooms: result.items,
        schedules: nextSchedules,
      });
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

  // Background round: same query, no veil, no error. Changes in place show
  // at once; rooms coming or going wait behind the update pill.
  async function refresh() {
    const query = lastQuery;
    if (!query || loading || error || slotError) return;
    const current = request;
    const [result, found] = await Promise.all([
      api<Collection<Room>>(availabilityPath(query)),
      fetchSchedules(query.date),
    ]);
    const fresh = toSchedules(result.items, found, query.date);
    if (current !== request || loading) return;
    // Failed: the bars on screen stay, the next search asks again.
    dayCache = cacheDay(query.date, found);
    // A day bar that failed this round keeps what it showed.
    for (const room of result.items)
      if (fresh[room.id] === null && schedules[room.id])
        fresh[room.id] = schedules[room.id];
    remember(viewer(), availabilityPath(query), {
      rooms: result.items,
      schedules: fresh,
    });
    // Rooms on screen take their new state and day bars at once. Rooms
    // coming or going wait behind the pill, but only those the filters
    // would list: the rest go in quietly, as nobody sees them.
    const split = splitFresh(rooms, result.items);
    const shifted = [...split.added, ...split.removed].filter(listed).length;
    if (shifted) {
      pending = { rooms: result.items, schedules: fresh, count: shifted };
      if (!same(split.rows, rooms)) rooms = allRooms = split.rows;
    } else {
      pending = null;
      if (!same(result.items, rooms)) rooms = allRooms = result.items;
    }
    // Bars of rooms still waiting to go keep what they showed.
    const bars = { ...schedules, ...fresh };
    if (!same(bars, schedules)) schedules = bars;
  }
  // Stays on the same page; the list just takes the new rows.
  function applyPending() {
    if (!pending) return;
    rooms = allRooms = pending.rooms;
    schedules = pending.schedules;
    pending = null;
  }

  // Day bars are a hint: one request for every room's day (a request per
  // room flooded the API); null when it fails, and then each bar shows as
  // failed.
  async function fetchSchedules(day: string) {
    const params = new URLSearchParams({
      start: taipeiISO(day, "08:00"),
      end: taipeiISO(day, "22:00"),
      pending: "true",
    });
    try {
      return (
        await api<{ items: Record<string, RoomSchedule> }>(
          `/rooms/schedules?${params}`,
        )
      ).items;
    } catch {
      return null;
    }
  }
  function toSchedules(
    list: Room[],
    found: Record<string, RoomSchedule> | null,
    day: string,
  ) {
    const next: Schedules = {};
    for (const room of list) {
      const schedule = found?.[room.id];
      if (!schedule) {
        next[room.id] = null;
        continue;
      }
      const ranges: Range[] = schedule.items.map((item) => ({
        from: minutesInDay(item.starts_at, day),
        to: minutesInDay(item.ends_at, day),
        kind: item.status === "pending" ? "wait" : "busy",
      }));
      for (const block of [
        ...(schedule.courses ?? []),
        ...(schedule.closures ?? []),
      ]) {
        ranges.push({
          from: minutesInDay(block.starts_at, day),
          to: minutesInDay(block.ends_at, day),
          kind: "busy",
        });
      }
      next[room.id] = ranges;
    }
    return next;
  }

  function changeDate() {
    // Moving onto today must not leave the window in the past.
    if (isPast(start)) {
      const fresh = defaultWindow();
      if (fresh.date === date) {
        start = fresh.start;
        end = fresh.end;
        timeChosen = false;
      }
    }
    void load();
  }
  // Time steps come a click at a time: ask once they stop for TIME_WAIT.
  const TIME_WAIT = 300;
  let timeTimer: ReturnType<typeof setTimeout> | undefined;
  function changeTime() {
    timeChosen = true;
    clearTimeout(timeTimer);
    timeTimer = setTimeout(() => void load(), TIME_WAIT);
  }
  // Today from the next 5-minute mark, keeping the length already set.
  const nowWindow = $derived.by(() => {
    const fresh = defaultWindow();
    if (fresh.date !== dateInput()) return null;
    const from = minutesOf(fresh.start)!;
    const length = minutesOf(end)! - minutesOf(start)!;
    const to = Math.min(from + length, DAY_END);
    void now; // re-evaluate as the clock moves
    return {
      start: fresh.start,
      end: to - from >= MIN_LENGTH ? clockOf(to) : fresh.end,
    };
  });
  function useNow() {
    if (!nowWindow) return;
    periods?.clear();
    date = dateInput();
    start = nowWindow.start;
    end = nowWindow.end;
    timeChosen = true;
    void load();
  }
  // Drop the periods: back to the time suggested from the clock.
  function clearPeriods() {
    periods?.clear();
    const fresh = defaultWindow();
    if (date === dateInput()) date = fresh.date;
    start = fresh.start;
    end = fresh.end;
    timeChosen = false;
    void load();
  }
  function changeBuilding() {
    floor = "";
  }
  function toggleEquipment(item: string, on: boolean) {
    equipment = on
      ? [...equipment, item]
      : equipment.filter((value) => value !== item);
  }
  function reset() {
    building = "";
    floor = "";
    capacity = undefined;
    unknownSeats = false;
    equipment = [];
  }
  const roomLink = (room: Room) => {
    const params = new URLSearchParams({ date: queried.date });
    if (timeChosen && !queriedPast) {
      params.set("start", queried.start);
      params.set("end", queried.end);
      if (periodApplied && queried.start === start && queried.end === end)
        params.set("by", "period");
    }
    // The head count filtered by fills the request's 借用人數.
    if (capacity) params.set("people", String(capacity));
    return `/rooms/${room.id}?${params}`;
  };
  const pastUntil = $derived(queried.date === dateInput() ? now : undefined);

  // Map ⇄ 系館 filter: the filter holds building names, the map official
  // codes; rooms tie the two together through their codes (INS203 → INS).
  let mapRefs = $state<Set<string>>(new Set());
  const refOf = (code: string) => refOfRoom(code, mapRefs);
  function commonest(values: (string | undefined)[]) {
    const counts = new Map<string, number>();
    for (const value of values)
      if (value) counts.set(value, (counts.get(value) ?? 0) + 1);
    return [...counts].sort((a, b) => b[1] - a[1])[0]?.[0];
  }
  const buildingRef = $derived(
    building
      ? (commonest(
          allRooms
            .filter((room) => room.building === building)
            .map((room) => refOf(room.code)),
        ) ?? "")
      : "",
  );
  function pickFromMap(ref: string | null) {
    if (!ref) {
      if (!building) return;
      building = "";
      changeBuilding();
      return;
    }
    const name = commonest(
      allRooms
        .filter((room) => refOf(room.code) === ref)
        .map((room) => room.building),
    );
    if (!name) {
      showToast("這棟大樓目前沒有開放借用的教室");
      return;
    }
    if (name === building) return;
    building = name;
    changeBuilding();
  }
  function toggleMark(code: string) {
    if (marked === code) {
      marked = "";
      return;
    }
    marked = code;
    if (mapRefs.size && !refOf(code))
      showToast(`${code} 還沒有地圖位置，請依門牌與位置描述前往`);
  }
  // Rooms with a request still waiting in the searched window (orange).
  const pendingIds = $derived(
    new Set(
      Object.entries(schedules)
        .filter(([, ranges]) =>
          ranges?.some(
            (range) =>
              range.kind === "wait" &&
              range.from < searched.to! &&
              range.to > searched.from!,
          ),
        )
        .map(([id]) => id),
    ),
  );
  const clock = (minutes: number) =>
    `${String(Math.floor(minutes / 60)).padStart(2, "0")}:${String(Math.round(minutes % 60)).padStart(2, "0")}`;
  const busyLabel = (room: Room) => {
    const ranges = schedules[room.id];
    const over =
      pastUntil && pastUntil > 8 * 60
        ? `${clock(Math.floor(Math.min(pastUntil, 22 * 60)))} 前已過；`
        : "";
    if (ranges === null) return `${room.code} 當日時段載入失敗`;
    if (!ranges) return `${room.code} 當日占用載入中`;
    if (!ranges.length)
      return `${room.code} ${over}當日 08:00–22:00 沒有已核准的借用`;
    return `${room.code} ${over}當日已占用：${ranges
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
      <DatePicker bind:value={date} label="借用日期" onchange={changeDate} />
    </div>
  </div>
  <div class="filter-row">
    <div class="filter time">
      <span class="eyebrow"
        >TIME・時段{#if !timeChosen}<span class="auto">依現在時間</span
          >{/if}</span
      >
      <div class="time-line">
        <TimeRange
          bind:start={
            () => minutesOf(start), (next) => (start = clockOf(next!))
          }
          bind:end={() => minutesOf(end), (next) => (end = clockOf(next!))}
          {earliest}
          suggested={!timeChosen}
          onchange={changeTime}
        />
        <button
          class="now"
          type="button"
          disabled={!nowWindow}
          title={nowWindow
            ? `改為今天 ${nowWindow.start}–${nowWindow.end}`
            : "今天已過可借用時間"}
          onclick={useNow}>現在</button
        >
      </div>
      {#if slotError}<p class="slot-error" role="alert">{slotError}</p>{/if}
    </div>
    <div class="filter by-period">
      <span class="eyebrow"
        >PERIOD・節次<span
          class="auto"
          class:applied={periodApplied}
          aria-live="polite">{periodNote}</span
        >{#if periodApplied}<button
            class="clear"
            type="button"
            onclick={clearPeriods}>清除</button
          >{/if}</span
      >
      <PeriodPicker
        bind:this={periods}
        bind:start={() => minutesOf(start), (next) => (start = clockOf(next!))}
        bind:end={() => minutesOf(end), (next) => (end = clockOf(next!))}
        {earliest}
        compact
        adopt={adoptPeriods}
        bind:note={periodNote}
        bind:applied={periodApplied}
        onchange={changeTime}
      />
    </div>
  </div>
  <div class="filter-row">
    <div class="filter building">
      <span class="eyebrow">BUILDING・系館</span>
      <Select
        label="系館"
        options={buildingOptions}
        bind:value={building}
        searchable
        searchPlaceholder="中文名稱或代號，如 INS"
        onchange={changeBuilding}
      />
    </div>
    {#if floorOptions.length > 2}
      <div class="filter floor">
        <span class="eyebrow">FLOOR・樓層</span>
        <Select label="樓層" options={floorOptions} bind:value={floor} />
      </div>
    {/if}
    <div class="filter seats">
      <div class="seats-head">
        <span class="eyebrow">SEATS・人數</span>
        <!-- Always there (greyed without a count), so the row never jumps. -->
        <label class="seats-unknown" class:off={!capacity}>
          <input
            type="checkbox"
            bind:checked={unknownSeats}
            disabled={!capacity}
          /><span
            >含容量未提供{#if capacity && !firstLoad}（{unknownCount} 間）{/if}</span
          >
        </label>
      </div>
      <label class="seats-input">
        <Stepper
          bind:value={capacity}
          name="人數"
          unit="人"
          min={1}
          max={1000}
          placeholder="不限"
        /><span>人以上</span>
      </label>
    </div>
    <div class="filter equip">
      <span class="eyebrow">EQUIPMENT・設備</span>
      <div class="chips">
        {#each BASE_EQUIPMENT as item (item)}
          <ToggleChip
            label={item}
            pressed={equipment.includes(item)}
            onchange={(on) => toggleEquipment(item, on)}
          />
        {/each}
        <span class="more-box" bind:this={moreBox}>
          <button
            type="button"
            class="more-chip"
            class:on={moreChosen > 0}
            aria-expanded={equipmentOpen}
            aria-controls={equipmentOpen ? "more-equipment" : undefined}
            onclick={() => (equipmentOpen = !equipmentOpen)}
            >更多{#if moreChosen}<b>{moreChosen}</b>{/if}</button
          >
          {#if equipmentOpen}
            <div
              class="more-panel"
              style:translate={moreShift ? `${moreShift}px 0` : undefined}
              bind:this={morePanel}
              id="more-equipment"
              role="group"
              aria-label="其他設備"
            >
              {#each moreEquipment as item (item)}
                <ToggleChip
                  label={item}
                  pressed={equipment.includes(item)}
                  onchange={(on) => toggleEquipment(item, on)}
                />
              {/each}
            </div>
          {/if}
        </span>
      </div>
    </div>
    <button class="reset" type="button" onclick={reset}>清除條件</button>
  </div>
</form>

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
      <div class="head-end">
        <p class="window">
          {shortDate(queried.date)}・<span class="figure">{queried.start}</span
          >–<span class="figure">{queried.end}</span>
        </p>
        <!-- By hand any time; rooms coming or going wait here (it hops). -->
        <RefreshButton
          pending={pending?.count ?? 0}
          busy={loading}
          onclick={() =>
            pending ? applyPending() : void load({ fresh: true })}
        />
      </div>
    </header>

    {#if firstLoad}
      <LoadingShape
        kind="plate"
        count={skeletonRows(limit, 0, 0, fitRows("plate"))}
        label="正在查詢教室"
      />
    {:else}<div class="body">
        {#if veiled}<RefreshVeil />{/if}
        {#if error}
          <EmptyState
            icon="search"
            tone="error"
            title="目前無法取得教室資訊"
            body={error}
          >
            {#snippet actions()}<Button
                variant="primary"
                onclick={() => load({ fresh: true })}>重新查詢</Button
              >{/snippet}
          </EmptyState>
        {:else if queriedPast}
          <EmptyState
            icon="clock"
            title="這個時段已經開始了"
            body="開始超過 5 分鐘的時段不能再借，結果也不再準確。"
          >
            {#snippet actions()}<Button
                variant="primary"
                onclick={() => {
                  jumpAhead();
                  void load();
                }}>改查最近可借的時段</Button
              >{/snippet}
          </EmptyState>
        {:else if !shown.length}
          <EmptyState
            icon="search"
            title="沒有符合條件的教室"
            body="試著放寬樓層、設備或人數限制，或選擇其他系館。"
          >
            {#snippet actions()}<Button variant="secondary" onclick={reset}
                >清除條件</Button
              >{/snippet}
          </EmptyState>
        {:else}
          {#if paged}<div class="pages top">{@render pager(true)}</div>{/if}
          <div
            class="list"
            use:motion={{
              kind: "results",
              key: `${answer}:${shownKey}:${pageStart}:${limit}`,
            }}
          >
            {#each pageRooms as room (room.id)}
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
                    failed={schedules[room.id] === null}
                    selection={searched}
                    past={pastUntil}
                    label={busyLabel(room)}
                  />
                {/snippet}
                {#snippet actions()}
                  <Button
                    variant="ghost"
                    size="sm"
                    onclick={() => toggleMark(room.code)}
                    >{marked === room.code ? "取消標示" : "在地圖標示"}</Button
                  >
                  <Button variant="primary" size="sm" href={roomLink(room)}
                    >查看與預約 →</Button
                  >
                {/snippet}
              </DoorPlate>
            {/each}
          </div>
          {#if paged}<div class="pages">{@render pager(false)}</div>{/if}
        {/if}
      </div>
    {/if}
    <p class="note">
      借用申請需完成校園身分驗證，並由管理員審核。紅色斜線表示課程或已占用的借用，橘色斜線表示審核中的申請。
    </p>
  </section>

  <aside class="map" aria-label="教室位置">
    <div class="map-head">
      <span class="eyebrow">MAP・位置</span>
      {#if marked}
        <span class="mark-chip">
          <span class="mark-text">標示中 <b>{marked}</b></span>
          <button
            type="button"
            aria-label="取消標示 {marked}"
            onclick={() => (marked = "")}
            ><Icon name="close" size={14} weight={2.6} /></button
          >
        </span>
      {/if}
    </div>
    <CampusMap
      rooms={allRooms}
      results={firstLoad || error ? [] : shown}
      pending={pendingIds}
      {marked}
      building={buildingRef}
      onbuilding={pickFromMap}
      onmark={(code) => (marked = code ?? "")}
      stale={queriedPast && !error && !firstLoad}
      onjump={() => {
        jumpAhead();
        void load();
      }}
    />
  </aside>
</div>

<!-- Above the plates with the page size; below them, count and turns. -->
{#snippet pager(top: boolean)}
  <Pager
    label={top ? "查詢結果分頁" : "查詢結果分頁（列表下方）"}
    offset={pageStart}
    {limit}
    total={shown.length}
    unit="間"
    sizes={top ? PAGE_SIZES : undefined}
    onpage={(delta) => {
      const next = pageStart + delta * limit;
      void turnPage(".results", () => {
        offset = next;
      });
    }}
    onsize={(size) => {
      limit = size;
      offset = 0;
      saveSize(SIZE_KEY, size);
    }}
  />
{/snippet}

<style>
  .filters {
    container: filters / inline-size;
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
  /* 時段 and 節次 are two ways to set one window: a rule joins them. */
  .by-period {
    padding-left: 32px;
    border-left: 1px solid var(--line-strong);
  }
  .building {
    width: 260px;
  }
  /* Select draws its own label; the eyebrow above already names it. */
  .floor {
    width: 140px;
  }
  .building :global(.field-label),
  .floor :global(.field-label) {
    position: absolute;
    width: 1px;
    height: 1px;
    overflow: hidden;
    clip-path: inset(50%);
    white-space: nowrap;
  }
  /* as tall as a bare eyebrow, so the input lines up with its neighbours */
  .seats-head {
    display: flex;
    align-items: center;
    gap: 14px;
    height: 18px;
  }
  .seats-unknown {
    display: flex;
    align-items: center;
    gap: 6px;
    font-size: 13px;
    line-height: 1;
    white-space: nowrap;
    color: var(--text-soft);
    cursor: pointer;
  }
  .seats-unknown.off {
    color: var(--text-muted);
    cursor: default;
  }
  .seats-unknown input {
    width: 16px;
    height: 16px;
    margin: 0;
    accent-color: var(--board);
    cursor: inherit;
  }
  .seats-input {
    display: flex;
    align-items: center;
    gap: 8px;
    font-size: 14px;
    font-weight: 700;
  }
  .seats-input :global(input) {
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
  .seats-input :global(input::placeholder) {
    font-family: var(--font-body);
    font-size: 16px;
    font-weight: 400;
    color: var(--text-muted);
  }
  .seats-input :global(input:focus) {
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
  /* same size as a chip; the dashed rule says "there is more here" */
  .more-chip {
    display: inline-flex;
    align-items: center;
    gap: 6px;
    min-height: var(--control-height);
    padding: 4px 14px;
    border: var(--border) dashed var(--board);
    border-radius: var(--radius);
    background: var(--paper);
    color: var(--board);
    font: inherit;
    font-size: 14px;
    font-weight: 700;
    cursor: pointer;
  }
  .more-chip:hover {
    background: var(--gold-pale);
  }
  .more-chip:focus-visible {
    outline: 3px solid var(--gold-line);
    outline-offset: 2px;
  }
  .more-chip.on {
    border-color: var(--gold-line);
    background: var(--gold-pale);
    color: var(--gold-deep);
  }
  .more-chip b {
    min-width: 18px;
    padding: 1px 5px;
    border-radius: 9px;
    background: var(--board);
    color: var(--paper);
    font-family: var(--font-figure);
    font-size: 12px;
    line-height: 16px;
    text-align: center;
  }
  /* floats over the page below the button; the row itself never moves */
  .more-box {
    position: relative;
  }
  .more-panel {
    position: absolute;
    top: calc(100% + 6px);
    /* right edges line up with the button; it opens toward the row */
    right: 0;
    z-index: 20;
    display: flex;
    flex-wrap: wrap;
    gap: 8px;
    width: max-content;
    max-width: min(360px, calc(100vw - 32px));
    padding: 10px;
    border: var(--border) solid var(--board);
    background: var(--paper);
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
  .layout {
    display: grid;
    grid-template-columns: minmax(0, 1fr) 420px;
    gap: 32px;
    margin-top: 32px;
    align-items: start;
  }
  .pages {
    display: flex;
    justify-content: flex-end;
    margin-top: 16px;
  }
  .pages.top {
    display: block;
    margin: 0 0 16px;
  }
  /* Stays under the page header while the results scroll (within them):
     the count, the window asked about and refresh stay at hand. */
  .results-head {
    position: sticky;
    top: var(--header-height);
    z-index: 3;
    padding-top: 12px;
    margin-top: -12px;
    background: var(--sand);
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
  .head-end {
    display: flex;
    align-items: center;
    gap: 14px;
    margin-left: auto;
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
  .auto {
    margin-left: 10px;
    font-family: var(--font-body);
    font-size: 12px;
    font-weight: 500;
    letter-spacing: 0;
    color: var(--text-muted);
  }
  /* Label above, inputs and 現在 in one line: the column's width comes from
     the inputs, so the label's note coming and going never moves 節次. */
  .time-line {
    display: flex;
    align-items: flex-end;
    gap: 12px;
  }
  .now {
    height: var(--control-height);
    padding: 0 14px;
    border: var(--border) solid var(--board);
    border-radius: var(--radius);
    background: var(--paper);
    color: var(--text);
    font: inherit;
    font-size: 14px;
    font-weight: 700;
    cursor: pointer;
  }
  .now:hover:not(:disabled) {
    background: var(--gold-pale);
  }
  .now:disabled {
    border-style: dashed;
    border-color: var(--line-strong);
    color: var(--text-muted);
    cursor: not-allowed;
  }
  .now:focus-visible,
  .clear:focus-visible {
    outline: 3px solid var(--gold-line);
    outline-offset: 2px;
  }
  .clear {
    margin-left: 10px;
    padding: 0;
    border: 0;
    background: none;
    color: var(--text-soft);
    font-family: var(--font-body);
    font-size: 12px;
    font-weight: 700;
    letter-spacing: 0;
    text-decoration: underline;
    text-underline-offset: 3px;
    cursor: pointer;
  }
  .auto.applied {
    font-weight: 700;
    color: var(--text);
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
  .map :global(.campus-map) {
    border: var(--border) solid var(--board);
    box-shadow: var(--shadow-raise);
  }
  .map-head {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 10px;
    min-height: 34px;
  }
  .mark-chip {
    display: inline-flex;
    align-items: center;
    gap: 6px;
    padding-left: 10px;
    background: var(--gold);
    color: var(--on-gold);
    border: var(--border) solid var(--board);
    font-size: 13px;
    font-weight: 700;
  }
  /* label and code share a baseline; the pair sits centred in the chip */
  .mark-text {
    display: inline-flex;
    align-items: baseline;
    gap: 6px;
    line-height: 1;
  }
  .mark-chip b {
    font-family: var(--font-figure);
    font-size: 17px;
  }
  .mark-chip button {
    display: grid;
    place-items: center;
    width: 32px;
    height: 30px;
    padding: 0;
    border: 0;
    border-left: var(--border) solid var(--board);
    background: transparent;
    color: inherit;
    cursor: pointer;
  }
  .mark-chip button:hover {
    background: var(--gold-hover);
  }
  .mark-chip button:focus-visible {
    outline: 3px solid var(--board);
    outline-offset: 2px;
  }
  /* Too narrow for one line (time + periods need ~1040px, the second row
     ~1100px): 節次, 設備 and 清除條件 all drop to their own lines at once,
     and 節次 loses the side rule that joined it to 時段. */
  @container filters (width < 1110px) {
    .by-period,
    .equip {
      flex-basis: 100%;
    }
    .by-period {
      padding-left: 0;
      border-left: 0;
    }
  }
  @media (max-width: 720px) {
    .filters {
      padding: 18px 16px;
    }
    .filter-row {
      gap: 20px 16px;
    }
    .date,
    .time,
    .building {
      width: 100%;
    }
    .time-line {
      flex-wrap: wrap;
    }
    .layout {
      grid-template-columns: minmax(0, 1fr);
      gap: 28px;
      margin-top: 24px;
    }
    .count .figure {
      font-size: 30px;
    }
    .map {
      position: static;
    }
  }
  .slot-error {
    margin: 0;
    font-size: 14px;
    font-weight: 700;
    color: var(--lamp-busy-text);
  }
  /* Phone: the window drops to its own line; date left, refresh right. */
  @media (max-width: 720px) {
    .head-end {
      flex-basis: 100%;
      justify-content: space-between;
    }
  }
</style>
