<script lang="ts">
  import Bone from "./Bone.svelte";
  import { gridTracks, type Column } from "./columns";
  // Loading placeholders shaped like the real content of each page, so the
  // layout does not jump when data arrives. Controls (tabs, filters) stay real.
  type Kind =
    "lines" | "plate" | "detail" | "record" | "notice" | "account" | "table";
  let {
    kind,
    count = 3,
    columns = 6,
    headers,
    actions = 2,
    label = "載入中",
  }: {
    kind: Kind;
    /** Repeats for list shapes (plate, record, notice, table rows, lines). */
    count?: number;
    /** Table columns; the last one is drawn as action buttons. */
    columns?: number;
    /** The real table's columns: titles drawn as text, same widths. */
    headers?: Column[];
    /** Buttons drawn in the last column. */
    actions?: number;
    label?: string;
  } = $props();
  const items = $derived(Array.from({ length: count }, (_, index) => index));
  const total = $derived(headers?.length ?? columns);
  const cols = $derived(Array.from({ length: total }, (_, index) => index));
  const buttons = $derived(
    Array.from({ length: actions }, (_, index) => index),
  );
  const lineWidths = ["92%", "78%", "85%", "60%"];
</script>

<div
  class="shape"
  data-kind={kind}
  role="status"
  aria-label={label}
  aria-busy="true"
>
  {#if kind === "lines"}
    {#each items as index (index)}
      <Bone w={lineWidths[index % lineWidths.length]} h={14} />
    {/each}
  {:else if kind === "plate"}
    {#each items as index (index)}
      <div class="plate">
        <div class="board">
          <Bone dark w={40} h={10} />
          <Bone dark w={118} h={34} />
          <Bone dark w={90} h={12} />
        </div>
        <div class="plate-body">
          <div class="row between plate-head">
            <Bone w={150} h={20} />
            <Bone w={96} h={16} />
          </div>
          <div class="row plate-meta">
            <Bone w={76} h={26} />
            <Bone w={56} h={22} />
            <Bone w={56} h={22} />
            <Bone w={56} h={22} />
          </div>
          <!-- DayBar: bar, then the hour labels under it. -->
          <div class="col day-bar">
            <Bone h={18} />
            <Bone h={10} />
          </div>
          <div class="row end">
            <Bone w={96} h={36} />
            <Bone w={120} h={36} />
          </div>
        </div>
      </div>
    {/each}
  {:else if kind === "detail"}
    <div class="detail">
      <div class="col">
        <div class="board tall">
          <Bone dark w={50} h={12} />
          <Bone dark w={190} h={52} />
          <Bone dark w={110} h={14} />
        </div>
        <!-- The facts list: 容納, 設備, 位置 (map + caption). -->
        <div class="facts">
          <span class="dt"><Bone w={110} h={14} /></span>
          <span class="dd seats"><Bone w={90} h={36} /></span>
          <span class="dt"><Bone w={130} h={14} /></span>
          <div class="dd row equip">
            <Bone w={64} h={28} />
            <Bone w={64} h={28} />
            <Bone w={64} h={28} />
          </div>
          <span class="dt"><Bone w={120} h={14} /></span>
          <div class="dd map">
            <Bone h={214} />
            <div class="caption">
              <Bone w={120} h={16} />
              <Bone h={14} />
              <Bone w="60%" h={14} />
              <Bone w={210} h={12} />
              <Bone w={170} h={12} />
            </div>
          </div>
        </div>
      </div>
      <!-- Mirrors the room page's 選擇時段 card: heading and mode, dates,
           summary, 時段 + 快速長度, 節次, day track, legend, rules. -->
      <div class="card slot">
        <div class="row between slot-head">
          <Bone w={110} h={28} />
          <span class="phone"><Bone w={148} h={44} /></span>
          <Bone w={348} h={44} />
        </div>
        <div class="row tight-row s16 dates">
          {#each Array.from({ length: 8 }, (_, i) => i) as i (i)}
            <Bone w={i === 7 ? 108 : 64} h={71} />
          {/each}
        </div>
        <div class="pad32 s16"><Bone w={220} h={22} /></div>
        <div class="row fields s14">
          <div class="col tight">
            <Bone w={90} h={18} />
            <div class="row times">
              <Bone w={64} h={44} /><Bone w={64} h={44} /><i></i><Bone
                w={64}
                h={44}
              /><Bone w={64} h={44} />
            </div>
          </div>
          <div class="col tight">
            <Bone w={130} h={18} />
            <div class="row tight-row">
              {#each Array.from({ length: 6 }, (_, i) => i) as i (i)}
                <Bone w={i === 0 ? 62 : 67} h={44} />
              {/each}
            </div>
          </div>
        </div>
        <div class="col tight s14">
          <Bone w={100} h={18} />
          <div class="row chips">
            {#each Array.from({ length: 11 }, (_, i) => i) as i (i)}
              <Bone w={48} h={44} />
            {/each}
          </div>
        </div>
        <div class="col track s28">
          <Bone h={72} />
          <Bone h={20} />
        </div>
        <div class="s14 legend-b"><Bone w={460} h={21} /></div>
        <div class="s16 note-b"><Bone w={420} h={21} /></div>
      </div>
    </div>
  {:else if kind === "record"}
    {#each items as index (index)}
      <div class="rec">
        <div class="board date">
          <Bone dark w={28} h={12} />
          <Bone dark w={58} h={28} />
        </div>
        <div class="rec-body">
          <div class="row">
            <Bone w={140} h={20} />
            <Bone w={110} h={22} />
          </div>
          <Bone w={240} h={16} />
          <Bone w={180} h={12} />
        </div>
        <div class="rec-state">
          <Bone w={72} h={16} />
          <Bone w={84} h={36} />
        </div>
      </div>
    {/each}
  {:else if kind === "notice"}
    {#each items as index (index)}
      <div class="notice">
        <Bone w={12} h={12} round />
        <div class="col tight">
          <Bone w={160} h={18} />
          <Bone w="70%" h={16} />
          <Bone w={120} h={12} />
        </div>
        <Bone w={84} h={36} />
      </div>
    {/each}
  {:else if kind === "account"}
    <div class="account">
      <div class="card acct">
        <Bone w={130} h={18} />
        <Bone w={120} h={34} />
        <div class="facts-bones">
          {#each [0, 1, 2, 3, 4] as row (row)}
            <div class="pair">
              <Bone w={90} h={14} />
              <Bone w={row === 0 ? 120 : 200} h={row === 0 ? 22 : 18} />
            </div>
          {/each}
        </div>
        <Bone w={420} h={21} />
      </div>
      <div class="card acct">
        <Bone w={150} h={14} />
        <Bone w={90} h={18} />
        <div class="row between">
          <Bone w={170} h={14} />
          <Bone w={56} h={28} />
        </div>
        <Bone h={10} />
        <div class="pair">
          <Bone w={60} h={14} />
          <Bone w={60} h={18} />
        </div>
        <div class="pair">
          <Bone w={60} h={14} />
          <Bone w={60} h={18} />
        </div>
      </div>
      <div class="card acct">
        <Bone w={130} h={18} />
        <Bone w={520} h={26} />
        <div class="row switch-bones">
          <Bone w={44} h={24} round />
          <Bone w={90} h={16} />
        </div>
      </div>
      <div class="next"><Bone h={44} /></div>
    </div>
  {:else if kind === "table"}
    <div
      class="table"
      style:--tracks={headers
        ? gridTracks(headers)
        : `repeat(${total - 1}, minmax(0, 1fr)) 200px`}
    >
      <div class="tr head">
        {#each cols as col (col)}
          {#if headers}<span class="th" class:num={headers[col].num}
              >{headers[col].label}</span
            >
          {:else}<Bone dark w={col === 0 ? 56 : 40} h={12} />{/if}
        {/each}
      </div>
      {#each items as index (index)}
        <!-- As the admin rows: a 36px first line, a second line, one height. -->
        <div class="tr body">
          {#each cols as col (col)}
            <div class="cell" class:num={headers?.[col].num}>
              {#if col === total - 1}
                <div class="line">
                  {#each buttons as button (button)}<Bone
                      w={72}
                      h={36}
                    />{/each}
                </div>
              {:else}
                <div class="line">
                  <Bone
                    w={col === 0 ? 64 : headers?.[col].num ? 28 : "80%"}
                    h={18}
                  />
                </div>
                {#if col < 3 && !headers?.[col].num}<Bone
                    w={col === 0 ? 70 : 60}
                    h={12}
                  />{/if}
              {/if}
            </div>
          {/each}
        </div>
      {/each}
    </div>
  {/if}
</div>

<style>
  .shape {
    display: flex;
    flex-direction: column;
    gap: 12px;
    animation: late 0s 200ms both;
  }
  .shape[data-kind="lines"] {
    gap: 10px;
  }
  .shape[data-kind="plate"] {
    gap: 16px;
  }
  .row {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 8px 12px;
  }
  .between {
    justify-content: space-between;
  }
  .end {
    justify-content: flex-end;
  }
  .col {
    display: flex;
    flex-direction: column;
    gap: 14px;
  }
  .col.tight {
    gap: 8px;
  }
  .board {
    display: flex;
    flex-direction: column;
    justify-content: space-between;
    gap: 10px;
    background: var(--board);
  }
  .card {
    display: flex;
    flex-direction: column;
    gap: 16px;
    padding: 22px 24px;
    background: var(--paper);
    border: var(--border) solid var(--line-strong);
  }
  /* Room detail's slot card: the same steps as SlotPicker, so nothing
     moves when it arrives. */
  .card.slot {
    gap: 0;
  }
  .s14 {
    margin-top: 14px;
  }
  .s16 {
    margin-top: 16px;
  }
  .s28 {
    margin-top: 28px;
  }
  .pad32 {
    display: flex;
    align-items: center;
    height: 32px;
  }
  .tight-row {
    gap: 8px;
  }
  .row.fields {
    align-items: flex-start;
    gap: 16px 32px;
  }
  /* hh : mm – hh : mm */
  .row.times {
    flex-wrap: nowrap;
    gap: 13px;
  }
  .row.times i {
    width: 3px;
  }
  .row.chips {
    gap: 6px;
  }
  .col.track {
    gap: 6px;
  }
  /* DoorPlate */
  .plate {
    display: flex;
    flex-wrap: wrap;
    gap: 0;
    background: var(--paper);
    border: var(--border) solid var(--line-strong);
  }
  .plate .board {
    flex: 0 0 176px;
    min-height: 168px;
    padding: 16px 20px;
  }
  .plate-body {
    flex: 1 1 320px;
    display: flex;
    flex-direction: column;
    gap: 12px;
    padding: 16px 22px;
  }
  /* Row heights of the real plate: 名稱+燈, 容納+設備, DayBar. */
  .plate-head {
    height: 29px;
  }
  .plate-meta {
    min-height: 28px;
  }
  .col.day-bar {
    gap: 4px;
    height: 32px;
  }

  /* Room detail */
  .detail {
    display: grid;
    grid-template-columns: 340px minmax(0, 1fr);
    gap: 32px;
    align-items: start;
  }
  /* The info column sits on the sand page, so its bones need more contrast. */
  .detail > .col {
    --bone-base: var(--line);
    --bone-shine: var(--sand-deep);
  }
  .detail > .col {
    gap: 20px;
  }
  /* Same box as the room plate: 56px code, 6px gold rule under. */
  .board.tall {
    height: 154px;
    padding: 20px 22px;
  }
  .facts {
    display: flex;
    flex-direction: column;
    gap: 6px;
  }
  .facts .dt {
    display: flex;
    align-items: center;
    height: 18px;
  }
  .facts .dd {
    margin-bottom: 14px;
  }
  .dd.seats {
    display: flex;
    align-items: center;
    height: 43px;
  }
  .dd.equip {
    height: 28px;
  }
  .dd.map {
    display: flex;
    flex-direction: column;
    gap: 13px;
  }
  .phone {
    display: none;
  }
  .caption {
    display: flex;
    flex-direction: column;
    justify-content: space-between;
    height: 127px;
  }
  /* My reservations */
  .rec {
    display: grid;
    grid-template-columns: 96px minmax(0, 1fr) auto;
    height: var(--record-height);
    background: var(--paper);
    border: var(--border) solid var(--line-strong);
  }
  .board.date {
    align-items: center;
    justify-content: flex-start;
    padding: 17px 8px 14px;
  }
  .rec-body {
    display: flex;
    flex-direction: column;
    justify-content: center;
    gap: 8px;
    padding: 14px 20px;
  }
  .rec-state {
    display: flex;
    align-items: center;
    gap: 14px;
    padding: 14px 20px;
  }
  /* Notifications */
  .notice {
    display: grid;
    grid-template-columns: 20px minmax(0, 1fr) auto;
    align-items: start;
    gap: 14px;
    padding: 16px 20px;
    background: var(--paper);
    border: 1px solid var(--line-strong);
    border-left: 6px solid var(--line-strong);
  }
  /* Account */
  /* As the account page: 2 × 2, top pair one height, button under. */
  .account {
    display: grid;
    grid-template-columns: minmax(0, 1fr) 380px;
    gap: 20px 32px;
    align-items: stretch;
  }
  .account .next {
    align-self: start;
  }
  /* Same box as the account page's cards, so the stacks match in height. */
  .card.acct {
    gap: 14px;
    padding: 24px 28px;
    border-color: var(--board);
  }
  .facts-bones {
    display: flex;
    flex-direction: column;
    justify-content: space-around;
    height: 187px; /* + 1px rule = the facts list */
    border-top: 1px solid var(--line);
  }
  .switch-bones {
    height: 44px;
  }
  .pair {
    display: grid;
    grid-template-columns: 140px minmax(0, 1fr);
    align-items: center;
    gap: 16px;
  }
  /* Admin tables */
  /* Mirrors the admin table: same frame, cell padding and column tracks. */
  .table {
    background: var(--paper);
    border: var(--border) solid var(--board);
    overflow: hidden;
  }
  .tr {
    display: grid;
    grid-template-columns: var(--tracks);
    align-items: start;
    min-width: var(--table-min, 960px);
    border-top: 1px solid var(--line);
  }
  .tr > :global(*) {
    min-width: 0;
    margin: 12px 14px;
  }
  .tr.body {
    height: var(--row-height);
  }
  .tr.body > .cell {
    display: flex;
    flex-direction: column;
    gap: 0;
    margin: 10px 14px;
  }
  .cell .line {
    display: flex;
    align-items: center;
    gap: 6px;
    height: 36px;
  }
  .cell.num {
    align-items: flex-end;
    margin-right: 28px;
  }
  .cell.num .line {
    justify-content: flex-end;
  }
  .tr.head > :global(*) {
    margin: 10px 14px;
  }
  .th.num {
    text-align: right;
    margin-right: 28px;
  }
  .th {
    color: var(--paper);
    font-size: 13px;
    font-weight: 700;
    line-height: 1.6;
    white-space: nowrap;
  }
  .tr.head {
    align-items: center;
    background: var(--board);
    border-top: 0;
  }
  /* Phone. Kept last so it wins over the shapes above. */
  @media (max-width: 720px) {
    /* No fixed-width bone may push past the screen. */
    .shape :global(.bone) {
      max-width: 100%;
    }
    .plate .board {
      flex: 1 1 100%;
      flex-direction: row;
      align-items: center;
      height: 53px; /* the code band: 30px code + padding */
      min-height: 0;
      padding: 0 16px;
    }
    .plate .board > :global(:first-child) {
      display: none;
    }
    .plate-body {
      flex-basis: 100%;
      padding: 14px 16px;
    }
    /* My reservations: as the phone card — date block down the left,
       text (98px) over lamp and button (44px). */
    .rec {
      grid-template-columns: 72px minmax(0, 1fr);
      height: auto;
    }
    .board.date {
      grid-row: 1 / 3;
      padding: 14px 4px 12px;
    }
    .rec-body {
      justify-content: space-around;
      height: 98px;
      padding: 12px 14px 6px;
      gap: 4px;
    }
    .rec-body .row {
      flex-wrap: nowrap;
      gap: 10px;
      overflow: hidden;
    }
    .rec-state {
      justify-content: space-between;
      height: 44px;
      padding: 0 14px 12px;
    }
    .detail {
      grid-template-columns: minmax(0, 1fr);
      gap: 24px;
    }
    /* Account: one column. The phone cards stack label over value, so
       they run taller; heights are the real cards' with full details. */
    .account {
      grid-template-columns: minmax(0, 1fr);
      gap: 20px;
    }
    .card.acct {
      padding: 20px 16px;
    }
    .account > .card:nth-child(1) {
      height: 484px;
    }
    .account > .card:nth-child(2) {
      justify-content: space-between;
      height: 307px;
    }
    .account > .card:nth-child(3) {
      height: 185px;
    }
    .facts-bones {
      flex: 1;
      height: auto;
    }
    .facts-bones .pair {
      grid-template-columns: minmax(0, 1fr);
      gap: 8px;
    }
    .board.tall {
      height: 142px; /* 44px code on phones */
    }
    .caption {
      height: 139px; /* the note wraps one more line */
    }
    /* 選擇時段, then 查看本週課表, then the mode switch, one per line. */
    .slot-head {
      flex-direction: column;
      align-items: flex-start;
      gap: 12px;
    }
    .slot-head > :global(:first-child) {
      margin-bottom: 1px; /* h2 is 29px */
    }
    .phone {
      display: block;
    }
    /* The week in one row of seven, 其他日期 under it (as DateStrip). */
    .dates {
      display: grid;
      grid-template-columns: repeat(7, minmax(0, 1fr));
      gap: 8px 4px;
    }
    .dates :global(.bone) {
      height: 67px !important; /* smaller date figure on phones */
    }
    .dates :global(.bone:not(:last-child)) {
      width: auto !important;
    }
    .dates :global(.bone:last-child) {
      grid-column: span 3;
    }
    /* Legend wraps to two lines, the rules note to two. */
    .legend-b {
      height: 60px;
    }
    .note-b {
      height: 40px;
    }
    .card {
      padding: 18px 16px;
    }
  }
</style>
