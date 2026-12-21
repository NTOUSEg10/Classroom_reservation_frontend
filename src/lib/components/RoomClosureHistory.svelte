<script lang="ts">
  import { api, message } from "#lib/api.ts";
  import { closureScope } from "#lib/closureScope.ts";
  import { addMonths, dateInput, formatDateTime } from "#lib/time.ts";
  import type { Room, RoomClosure } from "#lib/types.ts";
  import Button from "#lib/ui/Button.svelte";
  import ConfirmModal from "#lib/ui/ConfirmModal.svelte";
  import DatePicker from "#lib/ui/DatePicker.svelte";
  import Pager from "#lib/ui/Pager.svelte";
  import { hideTip, showTip, tooltip } from "#lib/ui/tip.ts";

  // Past closures by day: any batch whose period overlaps the chosen days
  // (both included), at most a year of them and up to today, the latest
  // first, five a page.
  type RoomChoice = Pick<Room, "id" | "building" | "active">;
  let {
    open = $bindable(false),
    rooms,
  }: { open?: boolean; rooms: RoomChoice[] } = $props();

  const PAGE = 5;
  const EARLIEST = "0001-01-01";
  const activeRooms = $derived(rooms.filter((room) => room.active));
  let today = $state(dateInput());
  let from = $state("");
  let to = $state("");
  let offset = $state(0);
  let items = $state<RoomClosure[]>([]);
  let total = $state(0);
  let loading = $state(false);
  let error = $state("");
  let generation = 0;
  let wasOpen = false;
  // The days the list below shows: set by 查詢, not by the pickers.
  let searched = $state<{ from: string; to: string } | null>(null);
  let toBox = $state<HTMLDivElement>();
  let tipTimer: ReturnType<typeof setTimeout> | undefined;

  // Every opening starts over: the pickers on a month back from today, to
  // today, and nothing searched until 查詢.
  $effect(() => {
    if (open && !wasOpen) {
      today = dateInput();
      from = addMonths(today, -1);
      to = today;
      generation++;
      searched = null;
      items = [];
      total = 0;
      offset = 0;
      error = "";
      loading = false;
    }
    if (!open && wasOpen) dropTip();
    wasOpen = open;
  });

  const latestTo = $derived(
    from && addMonths(from, 12) < today ? addMonths(from, 12) : today,
  );

  // A start after the end, or a year or more before it, moves the end, and
  // a bubble on the end says so.
  function changeFrom(date: string) {
    if (!date) return;
    const before = to;
    if (to < date) to = date;
    else if (to > addMonths(date, 12)) to = addMonths(date, 12);
    if (to > today) to = today;
    if (to !== before) pointToEnd(`已套用新的結束日 ${dayLabel(to)}`);
  }

  function pointToEnd(text: string) {
    const anchor = toBox?.querySelector<HTMLElement>("button");
    if (!anchor) return;
    dropTip();
    showTip(anchor, text, "info");
    tipTimer = setTimeout(dropTip, 3000);
  }

  function dropTip() {
    clearTimeout(tipTimer);
    const anchor = toBox?.querySelector<HTMLElement>("button");
    if (anchor) hideTip(anchor, "info");
  }

  async function search(at: number, range = { from, to }) {
    if (!range.from || !range.to) return;
    const current = ++generation;
    loading = true;
    error = "";
    try {
      const params = new URLSearchParams({
        ...range,
        limit: String(PAGE),
        offset: String(at),
      });
      const result = await api<{ items: RoomClosure[]; total: number }>(
        `/admin/room-closures/history?${params}`,
      );
      if (current !== generation) return;
      items = result.items;
      total = result.total;
      offset = at;
      searched = { ...range };
    } catch (cause) {
      if (current === generation) error = message(cause);
    } finally {
      if (current === generation) loading = false;
    }
  }

  // Page turns stay on the days last searched.
  function turn(delta: -1 | 1) {
    if (searched) void search(Math.max(0, offset + delta * PAGE), searched);
  }

  const WEEKDAYS = "日一二三四五六";
  /** 2026/11/20（週五） */
  function dayLabel(date: string) {
    const weekday = new Date(`${date}T12:00:00+08:00`).getUTCDay();
    return `${date.replaceAll("-", "/")}（週${WEEKDAYS[weekday]}）`;
  }

  function statusOf(batch: RoomClosure, now: number) {
    if (batch.rooms.every((room) => room.released_at)) return "已解除";
    if (Date.parse(batch.ends_at) <= now) return "已到期";
    return Date.parse(batch.starts_at) > now ? "尚未開始" : "停借中";
  }
  const range = (batch: RoomClosure) =>
    `${formatDateTime(batch.starts_at)} 至 ${formatDateTime(batch.ends_at)}`;
</script>

<ConfirmModal bind:open title="停借歷史" cancelLabel="關閉" wide compact>
  {#if open}
    <div class="days">
      <DatePicker
        label="起始日"
        calendarOnly
        bind:value={from}
        min={EARLIEST}
        max={today}
        initialDate={from}
        onchange={changeFrom}
      />
      <div bind:this={toBox}>
        <DatePicker
          label="結束日"
          calendarOnly
          bind:value={to}
          min={from || EARLIEST}
          max={latestTo}
          initialDate={to}
          onchange={dropTip}
        />
      </div>
      <Button
        variant="board"
        disabled={loading || !from || !to}
        onclick={() => {
          dropTip();
          void search(0);
        }}>查詢</Button
      >
    </div>
    <p class="note">停借時段與所選日期重疊就會列出，最多可查一年。</p>
    <p class="range">
      {#if searched}
        搜尋區間 {dayLabel(searched.from)} ~ {dayLabel(searched.to)}
      {:else}
        尚未套用區間
      {/if}
    </p>
    {#if error}
      <div class="error-line" role="alert">
        <span>{error}</span>
        <Button size="sm" onclick={() => search(offset, searched ?? undefined)}
          >重新載入</Button
        >
      </div>
    {:else if !items.length}
      {#if loading || searched}
        <p class="note empty" role="status">
          {loading ? "正在查詢停借紀錄…" : "這段期間沒有停借紀錄。"}
        </p>
      {/if}
    {:else}
      {@const now = Date.now()}
      <ul class="history" class:turning={loading} aria-busy={loading}>
        {#each items as batch (batch.id)}
          {@const reach = closureScope(batch, activeRooms)}
          <li>
            <strong>{batch.reason}</strong>
            <span
              >{range(batch)}・{#if reach.rooms}<button
                  type="button"
                  class="room-list"
                  use:tooltip={reach.rooms}>{reach.label}</button
                >{:else}{reach.label}{/if}・{statusOf(
                batch,
                now,
              )}{batch.cancelled_count
                ? `・取消 ${batch.cancelled_count} 筆借用`
                : ""}</span
            >
          </li>
        {/each}
      </ul>
    {/if}
    {#if total > PAGE}
      <Pager
        label="停借歷史分頁"
        {offset}
        limit={PAGE}
        {total}
        disabled={loading}
        onpage={turn}
      />
    {/if}
  {/if}
</ConfirmModal>

<style>
  .days {
    display: grid;
    grid-template-columns: repeat(2, minmax(0, 1fr)) auto;
    align-items: end;
    gap: 12px;
  }
  @media (max-width: 480px) {
    .days {
      grid-template-columns: minmax(0, 1fr);
    }
  }
  .range {
    font-weight: 700;
  }
  p {
    margin: 0;
  }
  .note,
  li span {
    color: var(--text-muted);
    font-size: 13px;
  }
  .empty {
    padding: 12px 0;
  }
  .history {
    margin: 0;
    padding: 0;
    list-style: none;
    transition: opacity 120ms ease;
  }
  .history.turning {
    opacity: 0.55;
    transition-delay: 150ms;
  }
  li {
    border-top: 1px solid var(--line);
    padding: 10px 0;
  }
  li span {
    display: block;
    margin-top: 4px;
  }
  .room-list {
    padding: 0;
    border: 0;
    background: none;
    color: inherit;
    font: inherit;
    text-decoration: underline;
    text-underline-offset: 3px;
    cursor: help;
  }
  .error-line {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 8px 16px;
    color: var(--danger);
  }
</style>
