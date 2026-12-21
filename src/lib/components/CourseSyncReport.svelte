<script lang="ts">
  import { api, json, message } from "#lib/api.ts";
  import {
    missingRooms,
    termLabel,
    type CourseSyncResult,
    type MissingRoom,
  } from "#lib/courseSyncReport.ts";
  import { floorLabel } from "#lib/floor.ts";
  import { loadCampus } from "#lib/map/data.ts";
  import type { Room } from "#lib/types.ts";
  import Button from "#lib/ui/Button.svelte";
  import ConfirmModal from "#lib/ui/ConfirmModal.svelte";
  import Light from "#lib/ui/Light.svelte";
  import Select from "#lib/ui/Select.svelte";
  import { buildingOptions } from "#lib/ui/buildings.ts";
  import { showToast } from "#lib/ui/toast.ts";

  let {
    result,
    rooms,
    onclose,
    oncreated,
  }: {
    result: CourseSyncResult;
    rooms: Pick<Room, "code" | "building">[];
    onclose: () => void;
    /** The rooms just added: the page lists them at once, then reloads. */
    oncreated: (created: Room[]) => void;
  } = $props();

  // Buildings the room list has no room in yet, by their campus map name.
  let campusNames = $state<Record<string, string>>({});
  $effect(() => {
    if (!result.unmatched_codes.length) return;
    loadCampus()
      .then((campus) => {
        campusNames = Object.fromEntries(
          campus.buildings.flatMap((item) =>
            item.ref && item.name ? [[item.ref, item.name]] : [],
          ),
        );
      })
      .catch(() => {});
  });
  // Shrinks as rooms are added: those added here count at once, even if
  // the page's reload fails.
  let added = $state<Pick<Room, "code" | "building">[]>([]);
  const missing = $derived(
    missingRooms(result.unmatched_codes, [...rooms, ...added], campusNames),
  );
  const missingSlots = $derived(
    missing.reduce((sum, room) => sum + room.slots, 0),
  );
  const CHIPS = 12;
  let allChips = $state(false);
  const chips = $derived(allChips ? missing : missing.slice(0, CHIPS));

  // ---- adding them ----
  type Row = MissingRoom & { add: boolean };
  let open = $state(false);
  let busy = $state(false);
  let error = $state("");
  let rows = $state<Row[]>([]);
  let done = $state(0);
  const buildings = $derived(
    buildingOptions(rooms, Object.values(campusNames)),
  );
  const picked = $derived(rows.filter((row) => row.add));
  const unplaced = $derived(picked.filter((row) => !row.building).length);
  // Floors go by − / ＋ and skip 0, as in 新增教室.
  const LOWEST_FLOOR = -20;
  const HIGHEST_FLOOR = 100;
  function stepFloor(row: Row, delta: 1 | -1) {
    let next = row.floor + delta;
    if (next === 0) next += delta;
    row.floor = Math.min(HIGHEST_FLOOR, Math.max(LOWEST_FLOOR, next));
    row.floorKnown = true;
  }
  function start() {
    rows = missing.map((room) => ({ ...room, add: !!room.building }));
    error = "";
    open = true;
  }
  async function add() {
    if (busy || !picked.length || unplaced) return;
    busy = true;
    error = "";
    done = 0;
    const failed: string[] = [];
    const kept = new Set<string>();
    const created: Room[] = [];
    for (const row of picked) {
      try {
        const room = await api<Room>("/admin/rooms", {
          method: "POST",
          body: json({
            code: row.code,
            name: `${row.building} ${row.number}`,
            building: row.building,
            floor: row.floor,
            capacity: null,
            equipment: [],
            location_text: "",
            active: true,
          }),
        });
        created.push(room);
        added = [...added, room];
      } catch (cause) {
        failed.push(`${row.code}：${message(cause)}`);
        kept.add(row.code);
      }
      done += 1;
    }
    busy = false;
    if (created.length) oncreated(created);
    if (failed.length) {
      error = `有 ${failed.length} 間沒有加入：${failed.join("；")}`;
      rows = rows.filter((row) => !row.add || kept.has(row.code));
    } else open = false;
    if (created.length)
      showToast(
        `已加入 ${created.length} 間教室，課表上這些教室的課會照常擋借用。容量與設備可在列表補上。`,
      );
  }
</script>

<section class="sync-card" aria-label="課表同步結果">
  <header>
    <span class="eyebrow">COURSE SYNC ・ 課表同步</span>
    <strong>{termLabel(result.term)}</strong>
    <button
      type="button"
      class="close"
      aria-label="關閉同步結果"
      onclick={onclose}>×</button
    >
  </header>
  <div class="numbers">
    <p><b>{result.slots}</b><span>筆節次已同步</span></p>
    {#if result.added || result.removed}
      <p class="change"><b>+{result.added}</b><span>新增</span></p>
      <p class="change"><b>−{result.removed}</b><span>移除</span></p>
      <p class="change"><b>{result.unchanged}</b><span>不變</span></p>
    {:else}
      <p class="same">與上次同步相同，沒有異動</p>
    {/if}
  </div>
  {#if missing.length || result.skipped || result.conflicts}
    <ul class="notes">
      {#if missing.length}
        <li class="missing">
          <div class="line">
            <Light
              tone="busy"
              size="sm"
              label="{missing.length} 個教室代碼不在清單"
            />
            <span class="why"
              >共 {missingSlots} 節課不會擋借用。若只是代碼寫法不同，請改成一致。</span
            >
            <Button size="sm" variant="board" onclick={start}
              >加入這些教室…</Button
            >
          </div>
          <div class="chips">
            {#each chips as room (room.code)}
              <span class="chip"
                ><b>{room.code}</b><small>{room.slots} 節</small></span
              >
            {/each}
            {#if missing.length > CHIPS}
              <button
                type="button"
                class="more"
                onclick={() => (allChips = !allChips)}
                >{allChips ? "收合" : `全部 ${missing.length} 個`}</button
              >
            {/if}
          </div>
        </li>
      {/if}
      {#if result.conflicts}
        <li>
          <Light
            tone="busy"
            size="sm"
            label="{result.conflicts} 筆借用與課表重疊"
          />
          <span class="why">請到審核與借用紀錄查看。</span>
        </li>
      {/if}
      {#if result.skipped}
        <li>
          <Light
            tone="off"
            size="sm"
            label="{result.skipped} 筆原始資料未匯入"
          />
          <span class="why">課表上缺少可用的教室或節次。</span>
        </li>
      {/if}
    </ul>
  {/if}
</section>

<ConfirmModal
  bind:open
  eyebrow="ROOM ・ 加入教室"
  title="加入課表上的教室"
  confirmLabel={picked.length ? `加入 ${picked.length} 間` : "加入"}
  confirmVariant="board"
  confirmDisabled={!picked.length || unplaced > 0}
  {busy}
  footerStatus={busy
    ? `正在加入 ${done}／${picked.length}…`
    : unplaced
      ? `還有 ${unplaced} 間沒選系館`
      : undefined}
  wide
  compact
  onconfirm={add}
>
  <p class="lead">
    系館與樓層由代碼推定，可用選單與 − ＋ 調整後再加入；名稱為「系館
    號碼」，容量、設備與位置說明之後可在列表補上。
  </p>
  <div class="table-wrap">
    <table>
      <thead>
        <tr>
          <th scope="col"><span class="sr-only">加入</span></th>
          <th scope="col">代碼</th>
          <th scope="col">系館</th>
          <th scope="col">樓層</th>
          <th scope="col" class="num">節數</th>
        </tr>
      </thead>
      <tbody>
        {#each rows as row (row.code)}
          <tr class:off={!row.add}>
            <td>
              <input
                type="checkbox"
                bind:checked={row.add}
                aria-label="加入 {row.code}"
                disabled={busy}
              />
            </td>
            <td class="code">{row.code}</td>
            <td class="building">
              <Select
                label="{row.code} 的系館"
                options={buildings}
                bind:value={row.building}
                placeholder="選擇系館"
                searchable
                searchPlaceholder="搜尋系館或代號"
                menuMinWidth={280}
                disabled={busy}
                onchange={() => (row.add = true)}
              />
            </td>
            <td class="floor">
              <div class="floor-control">
                <button
                  type="button"
                  aria-label="{row.code} 往下一層"
                  disabled={busy || row.floor <= LOWEST_FLOOR}
                  onclick={() => stepFloor(row, -1)}>−</button
                >
                <output aria-live="polite">{floorLabel(row.floor)}</output>
                <button
                  type="button"
                  aria-label="{row.code} 往上一層"
                  disabled={busy || row.floor >= HIGHEST_FLOOR}
                  onclick={() => stepFloor(row, 1)}>＋</button
                >
              </div>
              {#if !row.floorKnown}<small>號碼看不出樓層，請確認</small>{/if}
            </td>
            <td class="num">{row.slots}</td>
          </tr>
        {/each}
      </tbody>
    </table>
  </div>
  {#if error}<p class="error" role="alert">{error}</p>{/if}
</ConfirmModal>

<style>
  .sync-card {
    border: var(--border) solid var(--board);
    background: var(--paper);
  }
  header {
    display: flex;
    align-items: center;
    gap: 14px;
    padding: 6px 6px 6px 16px;
    background: var(--board);
    color: #fff;
  }
  .eyebrow {
    font-family: var(--font-figure);
    font-size: 14px;
    font-weight: 600;
    letter-spacing: var(--eyebrow-tracking);
    color: var(--board-muted);
  }
  header strong {
    flex: 1;
    font-size: 16px;
  }
  .close {
    width: 32px;
    height: 32px;
    border: 0;
    background: none;
    color: #fff;
    font-size: 22px;
    line-height: 1;
    cursor: pointer;
  }
  .close:hover {
    background: var(--board-line);
  }
  .close:focus-visible {
    outline: 3px solid var(--gold);
    outline-offset: -3px;
  }
  .numbers {
    display: flex;
    flex-wrap: wrap;
    align-items: baseline;
    gap: 8px 28px;
    padding: 12px 16px;
  }
  .numbers p {
    display: flex;
    align-items: baseline;
    gap: 6px;
    margin: 0;
  }
  .numbers b {
    font-family: var(--font-figure);
    font-size: 30px;
    font-weight: 700;
    line-height: 1;
  }
  .numbers span {
    font-size: 14px;
    color: var(--text-soft);
  }
  .numbers .change b {
    font-size: 22px;
  }
  .same {
    font-size: 14px;
    color: var(--text-muted);
  }
  .notes {
    display: grid;
    gap: 10px;
    margin: 0;
    padding: 12px 16px 14px;
    border-top: 1px solid var(--line);
    list-style: none;
  }
  .notes li {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 6px 12px;
  }
  .missing {
    flex-direction: column;
    align-items: stretch !important;
  }
  .line {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 6px 12px;
  }
  .line > :global(:last-child) {
    margin-left: auto;
  }
  .why {
    font-size: 14px;
    color: var(--text-soft);
  }
  .chips {
    display: flex;
    flex-wrap: wrap;
    gap: 6px;
  }
  .chip {
    display: inline-flex;
    align-items: baseline;
    gap: 5px;
    padding: 2px 8px;
    border: 1px solid var(--line-strong);
    background: var(--sand);
  }
  .chip b {
    font-family: var(--font-figure);
    font-size: 16px;
    font-weight: 600;
  }
  .chip small {
    font-size: 12px;
    color: var(--text-muted);
  }
  .more {
    padding: 2px 8px;
    border: 0;
    background: none;
    color: var(--gold-text);
    font-size: 14px;
    font-weight: 700;
    text-decoration: underline;
    cursor: pointer;
  }
  .more:focus-visible {
    outline: 3px solid var(--gold-line);
  }
  .lead {
    margin: 0 0 12px;
    font-size: 14px;
    color: var(--text-soft);
  }
  .table-wrap {
    max-height: min(52vh, 520px);
    overflow: auto;
    border: 1px solid var(--line);
  }
  table {
    width: 100%;
    border-collapse: collapse;
  }
  th {
    position: sticky;
    top: 0;
    z-index: 1;
    padding: 8px 10px;
    background: var(--board);
    color: #fff;
    font-size: 13px;
    text-align: left;
  }
  td {
    padding: 4px 10px;
    border-top: 1px solid var(--line);
    vertical-align: middle;
  }
  tr.off td:not(:first-child) {
    color: var(--text-muted);
  }
  .code {
    font-family: var(--font-figure);
    font-size: 18px;
    font-weight: 600;
  }
  .building {
    width: 46%;
  }
  .building :global(.field-label) {
    position: absolute;
    width: 1px;
    height: 1px;
    overflow: hidden;
    clip-path: inset(50%);
    white-space: nowrap;
  }
  .floor {
    white-space: nowrap;
  }
  .floor small {
    display: block;
    margin-top: 2px;
    font-size: 12px;
    color: var(--gold-text);
  }
  .floor-control {
    display: inline-flex;
    align-items: stretch;
    gap: 4px;
  }
  .floor-control output {
    display: grid;
    place-items: center;
    width: 52px;
    border-bottom: 3px solid var(--board);
    background: var(--sand);
    font-family: var(--font-figure);
    font-size: 18px;
    font-weight: 700;
  }
  .floor-control button {
    width: 32px;
    height: 32px;
    border: 2px solid var(--board);
    background: var(--paper);
    color: var(--board);
    font-size: 18px;
    font-weight: 700;
    line-height: 1;
    cursor: pointer;
  }
  .floor-control button:hover:not(:disabled) {
    background: var(--gold-pale);
  }
  .floor-control button:focus-visible {
    outline: 3px solid var(--gold-line);
    outline-offset: 1px;
  }
  .floor-control button:disabled {
    border-style: dashed;
    color: var(--text-muted);
    cursor: not-allowed;
  }
  .num {
    text-align: right;
  }
  td.num {
    font-family: var(--font-figure);
    font-size: 17px;
  }
  input[type="checkbox"] {
    width: 18px;
    height: 18px;
    accent-color: var(--board);
  }
  .error {
    margin: 12px 0 0;
    color: var(--lamp-busy-text);
  }
</style>
