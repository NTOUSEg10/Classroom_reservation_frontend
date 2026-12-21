<script lang="ts">
  import { onMount } from "svelte";
  import { get } from "svelte/store";
  import { api, json, message, session } from "#lib/api.ts";
  import { recall, remember } from "#lib/recall.ts";
  import { skeletonTimer } from "#lib/skeleton.ts";
  import { closureScope } from "#lib/closureScope.ts";
  import { autoRefresh } from "#lib/refresh.ts";
  import { addDays, dateInput, formatDateTime, taipeiISO } from "#lib/time.ts";
  import {
    statusLabels,
    type Collection,
    type Room,
    type RoomClosure,
    type RoomClosureBlock,
    type Status,
  } from "#lib/types.ts";
  import Bone from "#lib/ui/Bone.svelte";
  import Button from "#lib/ui/Button.svelte";
  import ConfirmModal from "#lib/ui/ConfirmModal.svelte";
  import DatePicker from "#lib/ui/DatePicker.svelte";
  import Field from "#lib/ui/Field.svelte";
  import Pager from "#lib/ui/Pager.svelte";
  import Select from "#lib/ui/Select.svelte";
  import TimeField from "#lib/ui/TimeField.svelte";
  import { clockOf, DAY_END, DAY_START, STEP } from "#lib/ui/slots.ts";
  import { tooltip } from "#lib/ui/tip.ts";
  import { showToast } from "#lib/ui/toast.ts";
  import RoomClosureChoices from "./RoomClosureChoices.svelte";
  import RoomClosureHistory from "./RoomClosureHistory.svelte";
  import RoomClosureRelease from "./RoomClosureRelease.svelte";

  type RoomChoice = Pick<Room, "id" | "building" | "name" | "code" | "active">;
  type Impact = {
    id: string;
    room_name: string;
    user_name: string;
    starts_at: string;
    ends_at: string;
    purpose: string;
    status: Status;
    can_cancel: boolean;
  };
  type Draft = Omit<RoomClosureBlock, "id"> & { room_ids: string[] };
  type Preview = {
    rooms: RoomChoice[];
    reservations: Impact[];
    draft: Draft;
    id: string;
    /** The scope as chosen, stored with the batch. */
    reach: Pick<RoomClosure, "scope" | "scope_building">;
  };
  type Scope = "all" | "building" | "rooms";

  let { rooms }: { rooms: RoomChoice[] } = $props();
  const scopes: { value: Scope; label: string }[] = [
    { value: "all", label: "全校教室" },
    { value: "building", label: "指定系館" },
    { value: "rooms", label: "指定教室" },
  ];
  const activeRooms = $derived(rooms.filter((room) => room.active));
  const buildings = $derived(
    [...new Set(activeRooms.map((room) => room.building).filter(Boolean))].map(
      (building) => ({ value: building, label: building }),
    ),
  );
  // The closures seen last show at once while fresh ones come.
  const KEPT = "admin:closures";
  const kept = recall<RoomClosure[]>(get(session)?.user.id, KEPT);
  let history = $state<RoomClosure[]>(kept ?? []);
  let now = $state(Date.now());
  let historyError = $state("");
  let historyLoading = $state(!kept);
  const settleHistory = skeletonTimer();
  let creating = $state(false);
  let busy = $state(false);
  let error = $state("");
  let scope = $state<Scope>("all");
  let building = $state("");
  let selectedRooms = $state<string[]>([]);
  let startDate = $state("");
  let endDate = $state("");
  let endDateEdited = $state(false);
  let startTime = $state(DAY_START);
  let endTime = $state(DAY_END);
  // Same 08:00–22:00 day as the room search, in 5-minute steps. On a one-day
  // closure the end only offers times after the start.
  const allTimes = Array.from(
    { length: (DAY_END - DAY_START) / STEP + 1 },
    (_, index) => DAY_START + index * STEP,
  );
  const startTimes = allTimes.filter((time) => time < DAY_END);
  const sameDay = $derived(!!startDate && startDate === endDate);
  const endTimes = $derived(
    sameDay ? allTimes.filter((time) => time > startTime) : allTimes,
  );
  $effect(() => {
    if (!endTimes.includes(endTime)) endTime = endTimes[0] ?? DAY_END;
  });
  const hoursOf = (times: number[]) => [
    ...new Set(times.map((time) => Math.floor(time / 60))),
  ];
  const minutesOf = (times: number[], value: number) =>
    times
      .filter((time) => Math.floor(time / 60) === Math.floor(value / 60))
      .map((time) => time % 60);
  // Nearest allowed time in `times` within `hour`, keeping `minute` if it can.
  const inHour = (times: number[], hour: number, minute: number) => {
    const choices = times.filter((time) => Math.floor(time / 60) === hour);
    return choices.find((time) => time % 60 === minute) ?? choices[0];
  };
  let hourFields: (TimeField | undefined)[] = $state([]);
  let minuteFields: (TimeField | undefined)[] = $state([]);
  let reason = $state("");
  let preview = $state<Preview | null>(null);
  let cancelIds = $state<string[]>([]);
  let releasing = $state<RoomClosure | null>(null);
  let browsing = $state(false);
  let generation = 0;

  const roomOptions = $derived(
    activeRooms.map((room) => ({
      value: room.id,
      label: `${room.code}・${room.name}`,
      keywords: room.building,
    })),
  );
  const targetRooms = $derived(
    activeRooms.filter(
      (room) =>
        scope === "all" ||
        (scope === "building" && room.building === building) ||
        (scope === "rooms" && selectedRooms.includes(room.id)),
    ),
  );
  $effect(() => {
    const valid = selectedRooms.filter((id) =>
      activeRooms.some((room) => room.id === id),
    );
    if (valid.length !== selectedRooms.length) selectedRooms = valid;
  });
  const previewBlocker = $derived.by(() => {
    if (!targetRooms.length) {
      if (!activeRooms.length) return "目前沒有啟用的教室。";
      return scope === "building" ? "請先選擇系館。" : "請至少選一間教室。";
    }
    if (!startDate || !endDate) return "請填妥開始與結束日期。";
    if (!reason.trim()) return "請先填寫停借原因。";
    return "";
  });
  const cancellable = $derived(
    preview?.reservations.filter((row) => row.can_cancel) ?? [],
  );
  const followUp = $derived(
    preview?.reservations.filter((row) => !row.can_cancel) ?? [],
  );

  onMount(() => {
    void loadHistory();
    const stop = autoRefresh(loadHistory);
    return () => {
      generation++;
      stop();
    };
  });

  async function loadHistory() {
    const current = ++generation;
    try {
      const result = await api<Collection<RoomClosure>>("/admin/room-closures");
      if (historyLoading) await settleHistory();
      if (current === generation) {
        history = result.items;
        historyError = "";
        remember(get(session)?.user.id, KEPT, result.items);
      }
    } catch (cause) {
      if (current === generation) historyError = message(cause);
    } finally {
      if (current === generation) {
        historyLoading = false;
        now = Date.now();
      }
    }
  }

  const availableToRelease = (batch: RoomClosure, time: number) =>
    Date.parse(batch.ends_at) > time &&
    batch.rooms.some((room) => !room.released_at);
  // Only batches still in force (not over, not every room released), the
  // soonest to start first.
  const current = $derived(
    history
      .filter((batch) => availableToRelease(batch, now))
      .sort((a, b) => Date.parse(a.starts_at) - Date.parse(b.starts_at)),
  );
  // Two batches a page; a page left empty (a batch gone) steps back.
  const HISTORY_PAGE = 2;
  let historyOffset = $state(0);
  const historyPageOffset = $derived(
    Math.min(
      historyOffset,
      Math.max(
        0,
        Math.floor((current.length - 1) / HISTORY_PAGE) * HISTORY_PAGE,
      ),
    ),
  );
  const historyPage = $derived(
    current.slice(historyPageOffset, historyPageOffset + HISTORY_PAGE),
  );
  const range = (item: Pick<RoomClosureBlock, "starts_at" | "ends_at">) =>
    `${formatDateTime(item.starts_at)} 至 ${formatDateTime(item.ends_at)}`;

  function startClosure() {
    const current = new Date();
    const today = dateInput(current);
    const opening = new Date(taipeiISO(today, clockOf(DAY_START)));
    startDate = current < opening ? today : addDays(today, 1);
    endDate = startDate;
    endDateEdited = false;
    startTime = DAY_START;
    endTime = DAY_END;
    scope = "all";
    building = "";
    reason = "";
    selectedRooms = [];
    preview = null;
    cancelIds = [];
    error = "";
    creating = true;
  }

  function changeStartDate(date: string) {
    if (date && (!endDateEdited || date > endDate)) endDate = date;
  }

  async function requestPreview() {
    if (previewBlocker) return;
    error = "";
    const draft: Draft = {
      room_ids: targetRooms.map((room) => room.id),
      starts_at: taipeiISO(startDate, clockOf(startTime)),
      ends_at: taipeiISO(endDate, clockOf(endTime)),
      reason: reason.trim(),
    };
    if (
      !(Date.parse(draft.starts_at) < Date.parse(draft.ends_at)) ||
      Date.parse(draft.ends_at) <= Date.now()
    ) {
      error = "結束須晚於開始時間和現在。";
      return;
    }
    busy = true;
    try {
      const result = await api<Pick<Preview, "rooms" | "reservations">>(
        "/admin/room-closures/preview",
        { method: "POST", body: json(draft) },
      );
      preview = {
        ...result,
        draft,
        id: crypto.randomUUID(),
        reach: {
          scope,
          scope_building: scope === "building" ? building : null,
        },
      };
      cancelIds = cancellable.map((row) => row.id);
    } catch (cause) {
      error = message(cause);
    } finally {
      busy = false;
    }
  }

  async function publish() {
    if (!preview) return;
    busy = true;
    error = "";
    try {
      const result = await api<{
        cancelled_count: number;
        skipped_count: number;
      }>("/admin/room-closures", {
        method: "POST",
        body: json({
          ...preview.draft,
          ...preview.reach,
          id: preview.id,
          cancel_ids: cancelIds,
        }),
      });
      creating = false;
      showToast(
        `已設定停借。${result.cancelled_count ? `已取消並通知 ${result.cancelled_count} 筆借用。` : ""}${result.skipped_count ? `有 ${result.skipped_count} 筆狀態已變更，已略過。` : ""}`,
      );
      await loadHistory();
    } catch (cause) {
      error = message(cause);
    } finally {
      busy = false;
    }
  }
</script>

<section class="closures" aria-labelledby="room-closures-title">
  <div class="toolbar">
    <h2 id="room-closures-title">時段停借</h2>
    <div class="selection-actions">
      <Button variant="secondary" onclick={() => (browsing = true)}
        >停借歷史</Button
      >
      <Button
        variant="board"
        disabled={!activeRooms.length || busy}
        onclick={startClosure}>批次停借</Button
      >
    </div>
  </div>
  {#if historyError}
    <div class="error-line" role="alert">
      <span>{historyError}</span>
      <Button size="sm" onclick={loadHistory}>重新載入</Button>
    </div>
  {/if}
  {#if current.length}
    <ul class="history">
      {#each historyPage as batch (batch.id)}
        {@const reach = closureScope(batch, activeRooms)}
        <li class="history-row">
          <div>
            <strong>{batch.reason}</strong>
            <span
              >{range(batch)}・{#if reach.rooms}<button
                  type="button"
                  class="room-list"
                  use:tooltip={reach.rooms}>{reach.label}</button
                >{:else}{reach.label}{/if}・{Date.parse(batch.starts_at) > now
                ? "尚未開始"
                : "停借中"}</span
            >
          </div>
          <Button size="sm" disabled={busy} onclick={() => (releasing = batch)}
            >恢復借用</Button
          >
        </li>
      {/each}
      <!-- A short last page keeps the height of a full one. -->
      {#if current.length > HISTORY_PAGE}
        {#each { length: HISTORY_PAGE - historyPage.length }, index (index)}
          <li class="history-row filler" aria-hidden="true">
            <div>
              <strong>&nbsp;</strong>
              <span>&nbsp;</span>
            </div>
            <Button size="sm" disabled>恢復借用</Button>
          </li>
        {/each}
      {/if}
    </ul>
    {#if current.length > HISTORY_PAGE}
      <Pager
        label="停借紀錄分頁"
        offset={historyPageOffset}
        limit={HISTORY_PAGE}
        total={current.length}
        onpage={(delta) =>
          (historyOffset = historyPageOffset + delta * HISTORY_PAGE)}
      />
    {/if}
  {:else if historyLoading}
    <!-- One row while loading: closer to an empty list or a short one. -->
    <p class="sr-only" role="status">正在載入停借紀錄…</p>
    <ul class="history" aria-hidden="true">
      {#each [0] as index (index)}
        <li class="history-row">
          <!-- The real row's lines, blank, with a bone on each: the same
               height by construction. -->
          <div class="bones">
            <strong>&nbsp;<Bone w={index ? 120 : 160} h={16} /></strong>
            <span>&nbsp;<Bone w={index ? 300 : 360} h={12} /></span>
          </div>
          <Bone w={84} h={36} />
        </li>
      {/each}
    </ul>
  {:else if !historyError}
    <p class="note" role="status">目前沒有時段停借紀錄。</p>
  {/if}
</section>

{#snippet timeControl(
  label: string,
  value: number,
  times: number[],
  update: (next: number) => void,
  index: number,
)}
  <div class="time-control" role="group" aria-label={label}>
    <span class="field-label">{label}</span>
    <div class="clock">
      <TimeField
        bind:this={hourFields[index]}
        label={`${label}・時`}
        options={hoursOf(times)}
        value={Math.floor(value / 60)}
        disabled={busy}
        onchange={(hour) => {
          const next = inHour(times, hour, value % 60);
          if (next !== undefined) update(next);
        }}
        onfilled={() => minuteFields[index]?.focus()}
      />
      <span aria-hidden="true">:</span>
      <TimeField
        bind:this={minuteFields[index]}
        label={`${label}・分`}
        options={minutesOf(times, value)}
        value={value % 60}
        disabled={busy}
        onchange={(minute) => update(Math.floor(value / 60) * 60 + minute)}
        onback={() => hourFields[index]?.eraseLast()}
      />
    </div>
  </div>
{/snippet}

<ConfirmModal
  bind:open={creating}
  title={preview ? "確認批次停借" : "指定時段批次停借"}
  {busy}
  wide
  compact={!preview}
  confirmLabel={preview ? "確認停借" : "預覽影響"}
  confirmVariant={preview ? "danger" : "board"}
  confirmDisabled={!preview && !!previewBlocker}
  onconfirm={preview ? publish : requestPreview}
>
  {#if creating && preview}
    <p>
      <b>{preview.rooms.length} 間教室</b>・{range(preview.draft)}・{preview
        .draft.reason}
    </p>
    {#if cancellable.length}
      <div class="toolbar">
        <h3>將取消的借用（{cancellable.length} 筆）</h3>
        <div class="selection-actions">
          <Button
            size="sm"
            disabled={busy}
            onclick={() => (cancelIds = cancellable.map((row) => row.id))}
            >全選</Button
          >
          <Button
            variant="ghost"
            size="sm"
            disabled={busy || !cancelIds.length}
            onclick={() => (cancelIds = [])}>清除選取</Button
          >
        </div>
      </div>
      <RoomClosureChoices
        label="取消並通知借用人"
        choices={cancellable}
        bind:selected={cancelIds}
        disabled={busy}
      >
        {#snippet children(row)}
          <b>{row.room_name}・{row.user_name}</b>
          <small>{range(row)}・{statusLabels[row.status]}</small>
          <small>{row.purpose}</small>
        {/snippet}
      </RoomClosureChoices>
      <p class="note" aria-live="polite">
        確認後會取消已勾選的 {cancelIds.length} 筆借用並通知借用人。
      </p>
    {/if}
    {#if followUp.length}
      <h3>已領鑰匙或已開始的借用（{followUp.length} 筆）</h3>
      <ul class="follow-up">
        {#each followUp as row (row.id)}
          <li>
            {row.room_name}・{row.user_name}・{range(row)}・{statusLabels[
              row.status
            ]}
          </li>
        {/each}
      </ul>
    {/if}
    {#if !preview.reservations.length}<p class="note">
        沒有受影響的借用。
      </p>{/if}
  {:else if creating}
    <div class="scope-fields">
      <Select
        label="停借範圍"
        options={scopes}
        bind:value={scope}
        disabled={busy}
      />
      {#if scope === "building"}
        <Select
          label="系館"
          options={buildings}
          bind:value={building}
          searchable
          searchPlaceholder="搜尋系館"
          menuMinWidth={240}
          disabled={busy}
        />
      {:else if scope === "rooms"}
        <Select
          label="教室"
          options={roomOptions}
          bind:selectedValues={selectedRooms}
          placeholder="選擇教室"
          searchable
          searchPlaceholder="搜尋教室名稱或代碼"
          menuMinWidth={260}
          disabled={busy}
        />
      {:else}
        <div class="scope-summary">
          <span class="field-label">啟用中的教室</span>
          <p>共 {targetRooms.length} 間</p>
        </div>
      {/if}
    </div>
    <div class="times">
      <div class="endpoint">
        <DatePicker
          label="開始日期"
          calendarOnly
          bind:value={startDate}
          min="0001-01-01"
          max="9999-12-31"
          initialDate={dateInput()}
          disabled={busy}
          onchange={changeStartDate}
        />
        {@render timeControl(
          "開始時間",
          startTime,
          startTimes,
          (next) => (startTime = next),
          0,
        )}
      </div>
      <div class="endpoint">
        <DatePicker
          label="結束日期"
          calendarOnly
          bind:value={endDate}
          min={startDate || "0001-01-01"}
          max="9999-12-31"
          initialDate={startDate || dateInput()}
          disabled={busy}
          onchange={() => (endDateEdited = true)}
        />
        {@render timeControl(
          "結束時間",
          endTime,
          endTimes,
          (next) => (endTime = next),
          1,
        )}
      </div>
    </div>
    <Field label="停借原因（必填）">
      <textarea
        rows="3"
        maxlength="500"
        required
        bind:value={reason}
        disabled={busy}
        aria-describedby="batch-closure-status"></textarea>
    </Field>
    <p
      id="batch-closure-status"
      class="note form-status"
      class:error-line={!!error || !!previewBlocker}
      role="status"
    >
      {previewBlocker || error || "借用人可看到停借原因・台灣時間"}
    </p>
  {/if}
  {#if error && preview}
    <p class="error-line" role="alert">{error}</p>
  {/if}
  {#snippet actions()}
    {#if creating && preview}
      <Button
        variant="secondary"
        disabled={busy}
        onclick={() => {
          preview = null;
          error = "";
        }}>返回設定</Button
      >
    {/if}
  {/snippet}
</ConfirmModal>

<RoomClosureHistory bind:open={browsing} {rooms} />

{#if releasing}
  <RoomClosureRelease
    batch={releasing}
    {history}
    {now}
    onclose={() => (releasing = null)}
    onreleased={() => {
      releasing = null;
      void loadHistory();
    }}
  />
{/if}

<style>
  .closures {
    display: grid;
    gap: 12px;
    padding: 16px;
    border: var(--border) solid var(--board);
    background: var(--paper);
  }
  h2,
  h3,
  p {
    margin: 0;
  }
  h2 {
    font-size: 20px;
    font-weight: 900;
  }
  h3 {
    font-size: 16px;
  }
  .toolbar,
  .history-row,
  .error-line {
    display: flex;
    align-items: center;
    flex-wrap: wrap;
    justify-content: space-between;
    gap: 8px 16px;
  }
  .history,
  .follow-up {
    margin: 0;
  }
  .history {
    list-style: none;
    padding: 0;
  }
  .bones {
    flex: 1;
    max-width: 360px;
  }
  .bones > * {
    position: relative;
    display: block;
  }
  .bones :global(.bone) {
    position: absolute;
    top: 50%;
    left: 0;
    max-width: 100%;
    transform: translateY(-50%);
  }
  .history-row.filler {
    visibility: hidden;
  }
  .history-row {
    border-top: 1px solid var(--line);
    padding: 10px 0;
  }
  .history-row > div > span {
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
  .note,
  .history-row span {
    color: var(--text-muted);
    font-size: 13px;
  }
  .scope-fields,
  .times,
  .endpoint {
    display: grid;
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: 8px 12px;
  }
  .scope-summary {
    display: grid;
    align-content: start;
    gap: 6px;
    line-height: 1.5;
  }
  .scope-summary p {
    display: flex;
    min-height: var(--control-height);
    align-items: center;
    color: var(--text-muted);
  }
  .endpoint {
    grid-template-columns: minmax(0, 1.15fr) minmax(0, 1fr);
    column-gap: 8px;
  }
  .time-control {
    display: grid;
    grid-template-columns: minmax(0, 1fr);
    gap: 6px;
    min-width: 0;
  }
  @media (max-width: 640px) {
    .times {
      grid-template-columns: minmax(0, 1fr);
    }
  }
  @media (max-width: 19rem) {
    .endpoint {
      grid-template-columns: minmax(0, 1fr);
    }
  }
  .clock {
    display: flex;
    align-items: center;
    gap: 4px;
  }
  .clock :global(.time-field) {
    flex: 1 1 0;
    min-width: 0;
    max-width: 64px;
  }
  .clock span {
    font-weight: 700;
  }
  .selection-actions {
    display: flex;
    flex-wrap: wrap;
    gap: 8px 12px;
  }
  .error-line {
    color: var(--danger);
  }
  .form-status {
    min-height: 1.4em;
  }
</style>
