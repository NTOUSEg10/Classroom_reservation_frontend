<script lang="ts">
  import { tooltip } from "#lib/ui/tip.ts";
  import { api, message } from "#lib/api.ts";
  import {
    weekDates,
    addDays,
    taipeiISO,
    dateInput,
    formatTime,
  } from "#lib/time.ts";
  import type {
    CourseBlock,
    Room,
    RoomSchedule,
    Reservation,
  } from "#lib/types.ts";
  import { motion } from "#lib/motion.ts";
  import { autoRefresh, same } from "#lib/refresh.ts";
  import { minutesInDay, weekdayLabel } from "#lib/ui/dates.ts";
  type WeekEvent = Pick<Reservation, "id" | "starts_at" | "ends_at"> &
    (
      | { status: Reservation["status"]; title?: never }
      | { status: "course" | "closure"; title: string }
    );

  let { room, date }: { room: Room; date: string } = $props();
  let events = $state<WeekEvent[]>([]);
  let error = $state("");
  let loading = $state(false);
  let weekOffset = $state(0);
  const preferredDay = $derived(addDays(date, weekOffset * 7));
  const days = $derived(weekDates(preferredDay));
  const hours = Array.from({ length: 15 }, (_, index) => index + 8);
  let generation = 0;
  $effect(() => {
    date;
    weekOffset = 0;
  });
  $effect(() => {
    const id = room.id;
    const dates = days;
    void load(id, dates);
    return () => {
      generation++;
    };
  });
  // Background rounds: same week, no veil, failures ignored.
  $effect(() => {
    const id = room.id;
    const dates = days;
    return autoRefresh(() => {
      if (!loading) return load(id, dates, true);
    });
  });
  async function load(id: string, dates: string[], quiet = false) {
    const request = quiet ? generation : ++generation;
    if (!quiet) {
      loading = true;
      error = "";
    }
    try {
      const result = await api<RoomSchedule>(
        `/rooms/${id}/schedule?${new URLSearchParams({ start: taipeiISO(dates[0], "00:00"), end: taipeiISO(addDays(dates[6], 1), "00:00"), pending: "true" })}`,
      );
      if (request !== generation) return;
      const courses = (result.courses ?? []).map(
        (course: CourseBlock): WeekEvent => ({
          ...course,
          id: "course:" + course.starts_at + ":" + course.ends_at,
          status: "course",
        }),
      );
      const closures = (result.closures ?? []).map((block): WeekEvent => ({
        ...block,
        id: "closure:" + block.id,
        status: "closure",
        title: `停借・${block.reason}`,
      }));
      const next = [...result.items, ...courses, ...closures];
      if (!same(next, events)) events = next;
      error = "";
    } catch (cause) {
      if (request === generation && !quiet) {
        events = [];
        error = message(cause);
      }
    } finally {
      if (request === generation && !quiet) loading = false;
    }
  }
  function eventStyle(event: WeekEvent, day: string) {
    const from = Math.max(480, minutesInDay(event.starts_at, day));
    const to = Math.min(1320, minutesInDay(event.ends_at, day));
    return `top:${((from - 480) / 840) * 100}%;height:${Math.max(((to - from) / 840) * 100, 3)}%`;
  }
  // Shown minutes of an event on a day; under an hour gets one line only.
  const shownMinutes = (event: WeekEvent, day: string) =>
    Math.min(1320, minutesInDay(event.ends_at, day)) -
    Math.max(480, minutesInDay(event.starts_at, day));
  const onDay = (event: WeekEvent, day: string) =>
    minutesInDay(event.starts_at, day) < 1320 &&
    minutesInDay(event.ends_at, day) > 480;
</script>

<section class="week" aria-label="{room.code} 週課表">
  <div class="tools">
    <p class="range">
      <span class="figure">{days[0].slice(5).replace("-", "/")}</span> –
      <span class="figure">{days[6].slice(5).replace("-", "/")}</span>
    </p>
    <div class="nav" role="group" aria-label="切換週次">
      <button type="button" onclick={() => (weekOffset -= 1)}>‹ 上一週</button>
      <button
        type="button"
        disabled={weekOffset === 0}
        onclick={() => (weekOffset = 0)}>選擇日期當週</button
      >
      <button type="button" onclick={() => (weekOffset += 1)}>下一週 ›</button>
    </div>
  </div>
  {#if error}
    <p class="flash" role="alert">
      {error}<button type="button" onclick={() => load(room.id, days)}
        >重新載入</button
      >
    </p>
  {/if}
  <div
    class="grid"
    aria-busy={loading}
    use:motion={{ kind: "results", key: `${room.id}:${days[0]}` }}
  >
    <div class="times" aria-hidden="true">
      <span class="head"></span>
      <div class="track">
        {#each hours as hour (hour)}<span
            class="figure"
            style:top="{((hour - 8) / 14) * 100}%"
            >{String(hour).padStart(2, "0")}</span
          >{/each}
      </div>
    </div>
    {#each days as day (day)}
      <div class="day" class:picked={day === date}>
        <span class="head" class:today={day === dateInput()}
          >{weekdayLabel(day)}<b class="figure">{Number(day.slice(8))}</b></span
        >
        <div class="track">
          {#each hours as hour (hour)}<i style:top="{((hour - 8) / 14) * 100}%"
            ></i>{/each}
          {#each events.filter( (event) => onDay(event, day) ) as event (event.id)}
            {@const range = `${formatTime(event.starts_at)}–${formatTime(event.ends_at)}`}
            {@const word =
              event.status === "course" || event.status === "closure"
                ? event.title
                : event.status === "pending"
                  ? "審核中"
                  : "已占用"}
            <div
              class="event"
              class:wait={event.status === "pending"}
              class:course={event.status === "course" ||
                event.status === "closure"}
              class:closure={event.status === "closure"}
              class:short={shownMinutes(event, day) < 60}
              data-motion="item"
              style={eventStyle(event, day)}
              use:tooltip={`${word} ${range}`}
            >
              <strong>{word}</strong><span
                >{formatTime(event.starts_at)}–<wbr />{formatTime(
                  event.ends_at,
                )}</span
              >
            </div>
          {/each}
        </div>
      </div>
    {/each}
  </div>
  <p class="note" role="status">
    {#if loading}正在更新本週課表…{:else if !events.length}本週沒有占用紀錄。{:else}紅色為課程、停借或已占用時段，橘色為審核中的申請。{/if}
  </p>
</section>

<style>
  .tools {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    justify-content: space-between;
    gap: 12px;
    margin-bottom: 14px;
  }
  .range {
    margin: 0;
    font-weight: 700;
  }
  .range .figure {
    font-size: 22px;
  }
  .nav {
    display: flex;
    gap: 6px;
  }
  .nav button {
    min-height: 36px;
    padding: 4px 12px;
    border: var(--border) solid var(--board);
    border-radius: var(--radius);
    background: var(--paper);
    color: var(--text);
    font: inherit;
    font-size: 14px;
    font-weight: 700;
    cursor: pointer;
  }
  .nav button:disabled {
    opacity: 1;
    border-style: dashed;
    border-color: var(--line-strong);
    color: var(--text-muted);
    cursor: not-allowed;
  }
  .flash {
    display: flex;
    align-items: center;
    gap: 12px;
    margin: 0 0 12px;
    padding: 10px 14px;
    background: var(--lamp-busy-halo);
    color: var(--lamp-busy-text);
    border-left: 4px solid var(--lamp-busy);
    font-weight: 700;
  }
  .flash button {
    margin-left: auto;
    border: 1px solid currentColor;
    background: var(--paper);
    color: inherit;
    font: inherit;
    cursor: pointer;
  }
  .grid {
    display: grid;
    grid-template-columns: 40px repeat(7, minmax(0, 1fr));
    border: var(--border) solid var(--board);
    background: var(--paper);
  }
  .head {
    height: 44px;
    display: flex;
    align-items: center;
    justify-content: center;
    gap: 6px;
    border-bottom: var(--border) solid var(--board);
    font-size: 13px;
    font-weight: 700;
  }
  .head .figure {
    font-size: 20px;
  }
  .head.today {
    box-shadow: inset 0 -4px 0 var(--gold);
  }
  .day {
    border-left: 1px solid var(--line);
  }
  .day.picked .head {
    background: var(--board);
    color: var(--paper);
  }
  /* 40px an hour: a 30-minute booking still fits one line of text. */
  .track {
    position: relative;
    height: 560px;
  }
  .times .track span {
    position: absolute;
    right: 6px;
    transform: translateY(-50%);
    font-size: 13px;
    color: var(--text-muted);
  }
  .times .track span:first-child {
    transform: none;
  }
  .times .track span:last-child {
    transform: translateY(-100%);
  }
  .track i {
    position: absolute;
    left: 0;
    right: 0;
    border-top: 1px dashed var(--line);
  }
  .event {
    position: absolute;
    left: 3px;
    right: 3px;
    display: flex;
    flex-direction: column;
    padding: 2px 6px;
    overflow: hidden;
    background: repeating-linear-gradient(
      -45deg,
      var(--lamp-busy-halo) 0 6px,
      var(--paper) 6px 9px
    );
    border-left: 4px solid var(--lamp-busy);
    font-size: 12px;
    line-height: 1.3;
  }
  .event strong {
    color: var(--lamp-busy-text);
  }
  .event.closure {
    z-index: 2;
  }
  /* Under review: may still clash, not yet held. */
  .event.wait {
    background: repeating-linear-gradient(
      -45deg,
      var(--lamp-wait-halo, var(--gold-pale)) 0 6px,
      var(--paper) 6px 9px
    );
    border-left-color: var(--lamp-wait);
  }
  .event.wait strong,
  .event.wait.short span {
    color: var(--lamp-wait-text);
  }
  /* Under an hour: the time alone on one line (已占用 is in the tooltip). */
  .event.short {
    justify-content: center;
    padding-block: 0;
    white-space: nowrap;
  }
  .event.short:not(.course) strong {
    display: none;
  }
  .event.course strong {
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  .event.short.course span {
    display: none;
  }
  .event.short span {
    overflow: hidden;
    text-overflow: ellipsis;
    font-weight: 700;
    color: var(--lamp-busy-text);
  }
  /* Phone: seven ~40px columns. Day name over date, 已占用 left to the
     colour and tooltip, the time breaks after its dash. */
  @media (max-width: 720px) {
    .grid {
      grid-template-columns: 30px repeat(7, minmax(0, 1fr));
    }
    .head {
      flex-direction: column;
      gap: 0;
      height: 48px;
      font-size: 11px;
      line-height: 1.2;
    }
    .head .figure {
      font-size: 17px;
    }
    .times .track span {
      right: 4px;
      font-size: 11px;
    }
    .event {
      left: 1px;
      right: 1px;
      padding: 2px 0 2px 3px;
      border-left-width: 3px;
      font-family: var(--font-figure);
      font-size: 11px;
      line-height: 1.15;
    }
    .event:not(.course) strong {
      display: none;
    }
    .event span {
      font-weight: 700;
      color: var(--lamp-busy-text);
    }
    .event.short span {
      text-overflow: clip;
    }
    .nav {
      width: 100%;
    }
    .nav button {
      flex: 1 1 auto;
      min-height: 44px;
      padding: 4px 8px;
    }
  }
  .note {
    margin: 10px 0 0;
    font-size: 13px;
    color: var(--text-muted);
  }
</style>
