<script lang="ts">
  import { onMount } from "svelte";
  import { api, json, message } from "#lib/api.ts";
  import { autoRefresh } from "#lib/refresh.ts";
  import { addDays, dateInput, formatDateTime, taipeiISO } from "#lib/time.ts";
  import {
    statusLabels,
    type Collection,
    type Room,
    type RoomClosureBlock,
    type Status,
  } from "#lib/types.ts";
  import Button from "#lib/ui/Button.svelte";
  import ConfirmModal from "#lib/ui/ConfirmModal.svelte";
  import DatePicker from "#lib/ui/DatePicker.svelte";
  import Field from "#lib/ui/Field.svelte";
  import Select from "#lib/ui/Select.svelte";
  import TimeField from "#lib/ui/TimeField.svelte";
  import { clockOf, DAY_END, DAY_START, STEP } from "#lib/ui/slots.ts";
  import { showToast } from "#lib/ui/toast.ts";

  type RoomChoice = Pick<Room, "id" | "building" | "name" | "code" | "active">;
  type ClosureRoom = RoomChoice & { released_at: string | null };
  type Closure = RoomClosureBlock & {
    rooms: ClosureRoom[];
    cancelled_count: number;
  };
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
  };
  type Scope = "all" | "building" | "rooms";

  let { rooms }: { rooms: RoomChoice[] } = $props();
  const scopes: { value: Scope; label: string }[] = [
    { value: "all", label: "全校教室" },
    { value: "building", label: "指定系館" },
    { value: "rooms", label: "指定教室" },
  ];
  const buildings = $derived(
    [...new Set(rooms.map((room) => room.building).filter(Boolean))].map(
      (building) => ({ value: building, label: building }),
    ),
  );
  let history = $state<Closure[]>([]);
  let now = $state(Date.now());
  let historyError = $state("");
  let historyLoading = $state(true);
  let dialog = $state<"create" | "release" | null>(null);
  let busy = $state(false);
  let error = $state("");
  let scope = $state<Scope>("all");
  let building = $state("");
  let selectedRooms = $state<string[]>([]);
  let startDate = $state("");
  let endDate = $state("");
  let startTime = $state(DAY_START);
  let endTime = $state(DAY_END);
  const hours = Array.from({ length: 24 }, (_, hour) => hour);
  const minutes = Array.from({ length: 60 / STEP }, (_, index) => index * STEP);
  let hourFields: (TimeField | undefined)[] = $state([]);
  let minuteFields: (TimeField | undefined)[] = $state([]);
  let reason = $state("");
  let preview = $state<Preview | null>(null);
  let cancelIds = $state<string[]>([]);
  let releasing = $state<Closure | null>(null);
  let releasedRooms = $state<string[]>([]);
  let generation = 0;

  const roomOptions = $derived(
    rooms.map((room) => ({
      value: room.id,
      label: `${room.code}・${room.name}`,
      keywords: room.building,
    })),
  );
  const targetRooms = $derived(
    rooms.filter(
      (room) =>
        scope === "all" ||
        (scope === "building" && room.building === building) ||
        (scope === "rooms" && selectedRooms.includes(room.id)),
    ),
  );
  const previewBlocker = $derived.by(() => {
    if (!targetRooms.length) {
      if (!rooms.length) return "目前沒有可選的教室。";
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
  const releaseChoices = $derived(
    releasing?.rooms.filter((room) => !room.released_at) ?? [],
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
      const result = await api<Collection<Closure>>("/admin/room-closures");
      if (current === generation) {
        history = result.items;
        historyError = "";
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

  const availableToRelease = (batch: Closure, time: number) =>
    Date.parse(batch.ends_at) > time &&
    batch.rooms.some((room) => !room.released_at);
  const range = (item: Pick<RoomClosureBlock, "starts_at" | "ends_at">) =>
    `${formatDateTime(item.starts_at)} 至 ${formatDateTime(item.ends_at)}`;

  function startClosure() {
    const current = new Date();
    const today = dateInput(current);
    const opening = new Date(taipeiISO(today, clockOf(DAY_START)));
    startDate = current < opening ? today : addDays(today, 1);
    endDate = startDate;
    startTime = DAY_START;
    endTime = DAY_END;
    scope = "all";
    building = "";
    reason = "";
    selectedRooms = [];
    preview = null;
    cancelIds = [];
    error = "";
    dialog = "create";
  }

  function changeStartDate(date: string) {
    if (!date) return;
    endDate = date;
    endTime = DAY_END;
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
      preview = { ...result, draft, id: crypto.randomUUID() };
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
        body: json({ ...preview.draft, id: preview.id, cancel_ids: cancelIds }),
      });
      dialog = null;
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

  function startRelease(batch: Closure) {
    releasing = batch;
    releasedRooms = batch.rooms
      .filter((room) => !room.released_at)
      .map((room) => room.id);
    error = "";
    dialog = "release";
  }

  function hasOverlappingClosure(roomId: string, batch: Closure) {
    const start = Math.max(now, Date.parse(batch.starts_at));
    const end = Date.parse(batch.ends_at);
    return history.some(
      (other) =>
        other.id !== batch.id &&
        Date.parse(other.starts_at) < end &&
        Date.parse(other.ends_at) > start &&
        other.rooms.some((room) => room.id === roomId && !room.released_at),
    );
  }

  async function release() {
    if (!releasing || !releasedRooms.length) return;
    busy = true;
    error = "";
    try {
      const result = await api<{ released_count: number }>(
        `/admin/room-closures/${releasing.id}/release`,
        { method: "POST", body: json({ room_ids: releasedRooms }) },
      );
      dialog = null;
      showToast(
        result.released_count
          ? `已解除 ${result.released_count} 間教室的批次停借。`
          : "所選教室已解除或停借已到期。",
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
    <Button
      variant="board"
      disabled={!rooms.length || busy}
      onclick={startClosure}>批次停借</Button
    >
  </div>
  {#if historyError}
    <div class="error-line" role="alert">
      <span>{historyError}</span>
      <Button size="sm" onclick={loadHistory}>重新載入</Button>
    </div>
  {/if}
  {#if history.length}
    <ul class="history">
      {#each history as batch (batch.id)}
        {@const canRelease = availableToRelease(batch, now)}
        <li class="history-row">
          <div>
            <strong>{batch.reason}</strong>
            <span
              >{range(batch)}・{batch.rooms.length} 間教室 ・{canRelease
                ? Date.parse(batch.starts_at) > now
                  ? "尚未開始"
                  : "停借中"
                : batch.rooms.every((room) => room.released_at)
                  ? "已解除"
                  : "已到期"}</span
            >
          </div>
          {#if canRelease}
            <Button
              size="sm"
              disabled={busy}
              onclick={() => startRelease(batch)}>恢復借用</Button
            >
          {/if}
        </li>
      {/each}
    </ul>
  {:else if !historyError}
    <p class="note" role="status">
      {historyLoading ? "正在載入停借紀錄…" : "目前沒有時段停借紀錄。"}
    </p>
  {/if}
</section>

{#snippet timeControl(
  label: string,
  value: number,
  update: (next: number) => void,
  index: number,
)}
  <div class="time-control" role="group" aria-label={label}>
    <span class="field-label">{label}</span>
    <div class="clock">
      <TimeField
        bind:this={hourFields[index]}
        label={`${label}・時`}
        options={hours}
        value={Math.floor(value / 60)}
        disabled={busy}
        onchange={(hour) => update(hour * 60 + (value % 60))}
        onfilled={() => minuteFields[index]?.focus()}
      />
      <span aria-hidden="true">:</span>
      <TimeField
        bind:this={minuteFields[index]}
        label={`${label}・分`}
        options={minutes}
        value={value % 60}
        disabled={busy}
        onchange={(minute) => update(Math.floor(value / 60) * 60 + minute)}
        onback={() => hourFields[index]?.eraseLast()}
      />
    </div>
  </div>
{/snippet}

<ConfirmModal
  open={dialog !== null}
  onclose={() => (dialog = null)}
  title={dialog === "release"
    ? "恢復借用"
    : preview
      ? "確認批次停借"
      : "指定時段批次停借"}
  {busy}
  wide
  fixedHeight={dialog === "create" && !preview}
  confirmLabel={dialog === "release"
    ? "確認恢復所選教室"
    : preview
      ? "確認停借"
      : "預覽影響"}
  confirmVariant={dialog !== "release" && preview ? "danger" : "board"}
  confirmDisabled={dialog === "release"
    ? !releasedRooms.length
    : !preview && !!previewBlocker}
  onconfirm={dialog === "release"
    ? release
    : preview
      ? publish
      : requestPreview}
>
  {#if dialog === "release" && releasing}
    <p>{releasing.reason}・{range(releasing)}</p>
    <div class="toolbar">
      <span>已選 {releasedRooms.length} 間教室</span>
      <Button
        size="sm"
        disabled={busy}
        onclick={() => (releasedRooms = releaseChoices.map((room) => room.id))}
        >選取整批</Button
      >
    </div>
    <div class="choices" role="group" aria-label="要恢復的教室">
      {#each releaseChoices as room (room.id)}
        <label>
          <input
            type="checkbox"
            bind:group={releasedRooms}
            value={room.id}
            disabled={busy}
          />
          <span>
            <b>{room.code}・{room.name}</b>
            {#if hasOverlappingClosure(room.id, releasing)}
              <small>另有停借，重疊時段維持停借</small>
            {/if}
          </span>
        </label>
      {/each}
    </div>
    <p class="note">已取消的預約維持取消。</p>
  {:else if dialog === "create" && preview}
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
      <div class="choices" role="group" aria-label="取消並通知借用人">
        {#each cancellable as row (row.id)}
          <label>
            <input
              type="checkbox"
              bind:group={cancelIds}
              value={row.id}
              disabled={busy}
            />
            <span>
              <b>{row.room_name}・{row.user_name}</b>
              <small>{range(row)}・{statusLabels[row.status]}</small>
              <small>{row.purpose}</small>
            </span>
          </label>
        {/each}
      </div>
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
  {:else if dialog === "create"}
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
          <span class="field-label">教室</span>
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
        />
        {@render timeControl(
          "結束時間",
          endTime,
          (next) => (endTime = next),
          1,
        )}
      </div>
    </div>
    <Field label="停借原因（必填）" autoGrow={false}>
      <textarea
        rows="1"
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
  {#if error && (dialog === "release" || preview)}
    <p class="error-line" role="alert">{error}</p>
  {/if}
  {#snippet actions()}
    {#if dialog === "create" && preview}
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
  .history-row {
    border-top: 1px solid var(--line);
    padding: 10px 0;
  }
  .history-row span,
  .choices small {
    display: block;
    margin-top: 4px;
  }
  .note,
  .history-row span,
  .choices small {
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
    gap: 6px;
    min-width: 0;
  }
  @media (max-width: 640px) {
    .times {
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
  .choices {
    display: grid;
    flex-shrink: 0;
    align-content: start;
    max-height: min(210px, 32dvh);
    overflow: auto;
    overscroll-behavior: contain;
    border: var(--border) solid var(--board);
    background: var(--sand);
  }
  .choices label {
    display: flex;
    align-items: flex-start;
    gap: 10px;
    padding: 8px 10px;
    cursor: pointer;
  }
  .choices label + label {
    border-top: 1px solid var(--line);
  }
  .choices input {
    width: 18px;
    height: 18px;
    flex: none;
    margin: 2px 0 0;
    accent-color: var(--board);
  }
  @media (forced-colors: none) {
    .choices input {
      appearance: none;
      display: grid;
      place-items: center;
      border: 1px solid var(--text-muted);
      border-radius: 2px;
      background: var(--paper);
      cursor: inherit;
    }
    .choices input:checked {
      border-color: var(--board);
      background: var(--board);
    }
    .choices input:checked::after {
      content: "";
      width: 5px;
      height: 10px;
      border: solid var(--paper);
      border-width: 0 2px 2px 0;
      transform: translateY(-1px) rotate(45deg);
    }
  }
  .choices input:focus-visible {
    outline: 2px solid var(--gold-line);
    outline-offset: 2px;
  }
  .error-line {
    color: var(--danger);
  }
  .form-status {
    min-height: 1.4em;
  }
</style>
