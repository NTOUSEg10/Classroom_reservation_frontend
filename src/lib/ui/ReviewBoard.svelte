<script lang="ts">
  import type { Conflict, Reservation } from "#lib/types.ts";
  import { dateInput, formatDateTime, formatTime } from "#lib/time.ts";
  import { shortDate } from "./dates";
  import { lampForStatus } from "./lamps";
  import { DAY_END, DAY_START } from "./slots";
  // Reviewing one request against the bookings it overlaps. Above: the
  // room's day as a chart, one row per booking (name | bar | reject tick),
  // scrolling past six rows. Below: this request beside the row picked
  // above, so there are only ever two to compare.
  let {
    record,
    rejectIds = $bindable([]),
  }: {
    record: Reservation;
    /** Overlapping pending requests ticked to be rejected on approval. */
    rejectIds?: string[];
  } = $props();

  type Entry = (Conflict | Reservation) & { self: boolean };
  const conflicts = $derived(record.conflicts ?? []);
  // Rows: this request, then what holds the room, then the other pending
  // ones by request time (the server's order).
  const rows = $derived<Entry[]>([
    { ...record, self: true },
    ...conflicts
      .filter((c) => c.status !== "pending")
      .map((c) => ({ ...c, self: false })),
    ...conflicts
      .filter((c) => c.status === "pending")
      .map((c) => ({ ...c, self: false })),
  ]);
  let picked = $state<string | null>(null);
  const other = $derived(
    rows.find((row) => !row.self && row.id === picked) ??
      rows.find((row) => !row.self),
  );
  const self = $derived(rows[0]);

  const TAIPEI_MS = 8 * 3_600_000;
  const minutes = (iso: string) => {
    const at = new Date(Date.parse(iso) + TAIPEI_MS);
    return at.getUTCHours() * 60 + at.getUTCMinutes();
  };
  const span = DAY_END - DAY_START;
  const at = (m: number) =>
    ((Math.max(DAY_START, Math.min(DAY_END, m)) - DAY_START) / span) * 100;
  const place = (entry: Entry) => {
    const from = at(minutes(entry.starts_at));
    const to = at(minutes(entry.ends_at));
    return `left:${from}%;width:${Math.max(to - from, 0.5)}%`;
  };
  const ticks = [8, 10, 12, 14, 16, 18, 20, 22];
  const tone = (entry: Entry) =>
    entry.self ? "self" : entry.status === "pending" ? "wait" : "held";
  const name = (entry: Entry) => entry.user_name || "借用人";
  const stateOf = (entry: Entry) =>
    entry.self ? "正在審核" : lampForStatus(entry.status).label;
  const timeText = (entry: Entry) =>
    `${formatTime(entry.starts_at)}–${formatTime(entry.ends_at)}`;
</script>

<div class="board">
  <section class="chart" aria-label="當天時段">
    <p class="day">
      {record.room_name || "教室"}・{shortDate(
        dateInput(new Date(record.starts_at)),
      )}
    </p>
    <div class="row head" aria-hidden="true">
      <span></span>
      <span class="axis">
        {#each ticks as tick (tick)}
          <span style:left="{at(tick * 60)}%"
            >{String(tick).padStart(2, "0")}</span
          >
        {/each}
      </span>
      <span class="tick-head">拒絕</span>
    </div>
    <ol class="rows">
      {#each rows as entry (entry.id)}
        <li
          class="row {tone(entry)}"
          class:picked={!entry.self && entry.id === other?.id}
        >
          {#if entry.self}
            <span class="who"
              ><b>★ {name(entry)}</b><small>{stateOf(entry)}</small></span
            >
          {:else}
            <button
              type="button"
              class="who"
              aria-pressed={entry.id === other?.id}
              onclick={() => (picked = entry.id)}
              ><b>{name(entry)}</b><small>{stateOf(entry)}</small></button
            >
          {/if}
          <span class="track" title={timeText(entry)}>
            <span class="bar" style={place(entry)}></span>
          </span>
          <span class="tick">
            {#if !entry.self && entry.status === "pending"}
              <input
                type="checkbox"
                value={entry.id}
                bind:group={rejectIds}
                aria-label="核准時一併拒絕 {name(entry)}"
              />
            {:else}<span class="dash">—</span>{/if}
          </span>
        </li>
      {/each}
    </ol>
  </section>

  <div class="compare">
    {#each [self, other] as entry, index (index)}
      {#if entry}
        <article class="pane {tone(entry)}">
          <p class="head-line">
            <b>{entry.self ? `★ ${name(entry)}` : name(entry)}</b>
            <span class="state" class:now={entry.self}>{stateOf(entry)}</span>
          </p>
          <p class="time figure">{timeText(entry)}</p>
          <p class="facts">
            登記 {formatDateTime(
              entry.created_at,
            )}{#if entry.attendees !== undefined}・{entry.attendees}
              人{/if}
          </p>
          {#if entry.purpose}<p class="purpose">{entry.purpose}</p>{/if}
          {#if !entry.self && entry.status !== "pending"}
            <p class="note">已占用此時段：{name(self)} 的申請無法核准</p>
          {:else if !entry.self}
            <p class="note soft">
              {rejectIds.includes(entry.id)
                ? `核准 ${name(self)} 時會一併拒絕`
                : `核准 ${name(self)} 時保留（之後再處理）`}
            </p>
          {/if}
        </article>
      {/if}
    {/each}
  </div>
</div>

<style>
  .board {
    display: flex;
    flex-direction: column;
    gap: 14px;
  }
  .chart {
    padding: 12px 14px;
    background: var(--sand);
    border-left: 4px solid var(--board);
  }
  .day {
    margin: 0 0 6px;
    font-weight: 700;
  }
  /* name | track | tick: the same columns for the axis and every row. */
  .row {
    display: grid;
    grid-template-columns: 116px minmax(0, 1fr) 40px;
    align-items: center;
    gap: 10px;
  }
  .head {
    height: 20px;
    font-size: 12px;
    color: var(--text-muted);
    scrollbar-gutter: stable;
    overflow: hidden;
  }
  .axis {
    position: relative;
    height: 100%;
  }
  .axis span {
    position: absolute;
    transform: translateX(-50%);
  }
  .tick-head {
    text-align: center;
  }
  /* Six rows show; more scroll inside, under the fixed axis. */
  .rows {
    max-height: calc(36px * 6);
    margin: 0;
    padding: 0;
    overflow-y: auto;
    scrollbar-gutter: stable;
    list-style: none;
  }
  .rows .row {
    height: 36px;
    border-top: 1px solid var(--line);
  }
  .rows .row.picked {
    background: var(--paper);
  }
  .who {
    display: flex;
    flex-direction: column;
    min-width: 0;
    padding: 0 0 0 6px;
    border: 0;
    border-left: 3px solid transparent;
    background: none;
    color: inherit;
    font: inherit;
    text-align: left;
    line-height: 1.2;
  }
  button.who {
    cursor: pointer;
  }
  button.who:hover b {
    text-decoration: underline;
  }
  button.who:focus-visible {
    outline: 2px solid var(--gold-line);
  }
  .picked .who {
    border-left-color: var(--board);
  }
  .who b {
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
    font-size: 14px;
  }
  .who small {
    font-size: 12px;
    color: var(--text-muted);
  }
  .track {
    position: relative;
    height: 100%;
    background: repeating-linear-gradient(
      90deg,
      var(--line) 0 1px,
      transparent 1px calc(100% / 7)
    );
  }
  /* One shape for every bar; colour alone tells them apart. */
  .bar {
    position: absolute;
    top: 9px;
    bottom: 9px;
    border-radius: 3px;
  }
  .self .bar {
    background: var(--gold);
  }
  .wait .bar {
    background: var(--lamp-wait);
  }
  .held .bar {
    background: var(--lamp-busy);
  }
  .tick {
    display: flex;
    justify-content: center;
  }
  .tick input {
    width: 16px;
    height: 16px;
    accent-color: var(--danger);
    cursor: pointer;
  }
  .dash {
    color: var(--text-muted);
  }
  .compare {
    display: grid;
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: 12px;
  }
  .pane {
    display: flex;
    flex-direction: column;
    gap: 6px;
    min-width: 0;
    padding: 12px 14px;
    border: 1px solid var(--line-strong);
    border-top: 4px solid var(--lamp-wait);
    border-radius: var(--radius);
    background: var(--paper);
  }
  .pane.self {
    border-top-color: var(--gold);
  }
  .pane.held {
    border-top-color: var(--lamp-busy);
  }
  .pane p {
    margin: 0;
  }
  .head-line {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 8px;
  }
  .state {
    font-size: 13px;
    color: var(--text-muted);
  }
  .state.now {
    display: inline-flex;
    align-items: center;
    height: 22px;
    padding: 0 8px;
    line-height: 1;
    border-radius: var(--radius);
    background: var(--gold-pale);
    color: var(--gold-deep);
    font-weight: 700;
  }
  .time {
    font-size: 20px;
  }
  .facts {
    font-size: 13px;
    color: var(--text-soft);
  }
  .purpose {
    box-sizing: content-box;
    max-height: calc(1.6em * 5);
    overflow-y: auto;
    padding: 6px 8px;
    background: var(--sand);
    font-size: 14px;
    line-height: 1.6;
    white-space: pre-wrap;
    overflow-wrap: anywhere;
  }
  .note {
    font-size: 13px;
    font-weight: 700;
    color: var(--lamp-busy-text);
  }
  .note.soft {
    color: var(--text-muted);
  }
  @media (max-width: 560px) {
    .compare {
      grid-template-columns: minmax(0, 1fr);
    }
    .row {
      grid-template-columns: 84px minmax(0, 1fr) 36px;
    }
  }
</style>
