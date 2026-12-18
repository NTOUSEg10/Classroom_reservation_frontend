<script lang="ts">
  import { onMount, tick, untrack } from "svelte";
  import Icon from "#lib/components/Icon.svelte";
  import { api, json, message } from "#lib/api.ts";
  import { formatDateTime, formatTime } from "#lib/time.ts";
  import type { Collection, Reservation } from "#lib/types.ts";
  import Bone from "./Bone.svelte";
  import Button from "./Button.svelte";
  import ConfirmModal from "./ConfirmModal.svelte";
  import Field from "./Field.svelte";
  import Light from "./Light.svelte";
  import Pager from "./Pager.svelte";
  import { tooltip } from "./tip";
  import {
    addPendingReview,
    addReservationRoomFilters,
    type ReservationRoomFilters,
  } from "./reservationRoomFilters";

  type Decision = "approved" | "rejected";
  type Outcome = { id: string; reason?: string };
  let {
    filters,
    reviewCheck,
    onclose,
    oncomplete,
  }: {
    filters: ReservationRoomFilters;
    reviewCheck: string;
    onclose: () => void;
    oncomplete: () => void;
  } = $props();

  const appliedFilters = untrack(() => ({ ...filters }));
  const appliedReviewCheck = untrack(() => reviewCheck);
  const pageSize = 5;
  const dateLabel = new Intl.DateTimeFormat("zh-TW", {
    timeZone: "Asia/Taipei",
    month: "2-digit",
    day: "2-digit",
    weekday: "short",
  });
  let open = $state(true);
  let records = $state<Reservation[]>([]);
  let selected = $state<Reservation[]>([]);
  let purposeRecord = $state<Reservation | null>(null);
  let showConflicts = $state(false);
  let reason = $state("");
  let pageOffset = $state(0);
  let total = $state(0);
  let loading = $state(true);
  let selectingAll = $state(false);
  let hasLoaded = $state(false);
  let submitting = $state(false);
  let loadError = $state("");
  let submitError = $state("");
  let result = $state<{ decision: Decision; outcomes: Outcome[] } | null>(null);
  let active = true;
  let loadGeneration = 0;
  const selectedById = $derived(new Map(selected.map((row) => [row.id, row])));
  const selectionLocked = $derived(
    submitting || loading || selectingAll || !!loadError,
  );
  const conflicts = $derived.by(() => {
    const ids = new Set<string>();
    const furthestByRoom = new Map<string, { id: string; end: number }>();
    const intervals = selected.map((row) => ({
      id: row.id,
      room: row.room_id,
      start: Date.parse(row.starts_at),
      end: Date.parse(row.ends_at),
    }));
    intervals.sort((a, b) => a.start - b.start);
    for (const { id, room, start, end } of intervals) {
      const furthest = furthestByRoom.get(room);
      if (furthest && start < furthest.end) {
        ids.add(id);
        ids.add(furthest.id);
      }
      if (!furthest || end > furthest.end)
        furthestByRoom.set(room, { id, end });
    }
    return ids;
  });
  const headers = ["選取", "申請人", "教室", "時段", "人數", "衝突", ""];

  onMount(() => {
    void load(0);
    return () => {
      active = false;
    };
  });

  function pendingParams(params: Record<string, string>) {
    const query = addReservationRoomFilters(
      new URLSearchParams(params),
      appliedFilters,
    );
    return addPendingReview(query, appliedReviewCheck);
  }

  async function load(offset: number) {
    const generation = ++loadGeneration;
    loading = true;
    loadError = "";
    try {
      const params = pendingParams({
        limit: String(pageSize),
        offset: String(offset),
      });
      const response = await api<Collection<Reservation>>(
        `/reservations?${params}`,
      );
      if (!active || generation !== loadGeneration) return;
      records = response.items;
      total = response.total ?? response.items.length;
      pageOffset = offset;
      hasLoaded = true;
    } catch (cause) {
      if (active && generation === loadGeneration) loadError = message(cause);
    } finally {
      if (active && generation === loadGeneration) loading = false;
    }
  }

  function unselect(id: string) {
    selected = selected.filter((row) => row.id !== id);
    submitError = "";
  }

  async function removeConflict(id: string, button: HTMLElement) {
    const dialog = button.closest("dialog");
    unselect(id);
    await tick();
    if (!dialog?.open) return;
    const next = dialog.querySelector<HTMLElement>(".conflict-list button");
    (next ?? dialog.querySelector("button"))?.focus();
  }

  async function selectAll() {
    if (selectionLocked || !total) return;
    selectingAll = true;
    submitError = "";
    try {
      const params = pendingParams({ all_pending: "true" });
      const response = await api<Collection<Reservation>>(
        `/reservations?${params}`,
      );
      if (!active) return;
      if (response.items.length !== response.total)
        throw new Error("未能載入全部待審申請，請重試");
      selected = response.items;
    } catch (cause) {
      if (active) submitError = message(cause);
    } finally {
      if (active) selectingAll = false;
    }
  }

  function blockedReason(decision: Decision) {
    if (submitting) return "正在處理已選申請";
    if (selectingAll) return "正在全選待審申請";
    if (loading) return "待審申請載入中";
    if (loadError) return "申請載入失敗，請先重試";
    if (!selected.length) return "請至少選取 1 筆申請";
    if (decision === "approved" && conflicts.size)
      return `點「已選 ${selected.length} 筆申請（有衝突）」查看時段重疊`;
    if (decision === "rejected" && !reason.trim()) return "請填寫共同回覆理由";
  }

  async function review(decision: Decision) {
    if (blockedReason(decision)) return;
    submitting = true;
    submitError = "";
    const reservation_ids = selected.map((row) => row.id);
    try {
      if (decision === "approved") {
        const response = await api<{
          approved_ids: string[];
          skipped: Outcome[];
        }>("/admin/reservations/batch-approve", {
          method: "POST",
          body: json({ reservation_ids }),
        });
        result = {
          decision,
          outcomes: [
            ...response.approved_ids.map((id) => ({ id })),
            ...response.skipped,
          ],
        };
      } else {
        const response = await api<{
          rejected_ids: string[];
          skipped_ids: string[];
        }>("/admin/reservations/batch-reject", {
          method: "POST",
          body: json({ reservation_ids, reason: reason.trim() }),
        });
        result = {
          decision,
          outcomes: [
            ...response.rejected_ids.map((id) => ({ id })),
            ...response.skipped_ids.map((id) => ({
              id,
              reason: "申請已處理或找不到",
            })),
          ],
        };
      }
      if (active) oncomplete();
    } catch (cause) {
      if (active) submitError = message(cause);
    } finally {
      if (active) submitting = false;
    }
  }

  const describeReservation = (row: Reservation) =>
    `${row.user_name || row.user_id}・${row.room_name || "教室借用"}・${formatDateTime(row.starts_at)}`;
</script>

<ConfirmModal
  bind:open
  batchReview
  title={result ? "批次審核結果" : "批次審核借用申請"}
  busy={submitting || !!purposeRecord || showConflicts}
  cancelLabel={result ? "關閉" : "取消"}
  {onclose}
>
  {#if result}
    {@const verb = result.decision === "approved" ? "核准" : "駁回"}
    <p role="status">
      已{verb}
      {result.outcomes.filter((row) => !row.reason).length} 筆
    </p>
    <ul class="results">
      {#each result.outcomes as outcome (outcome.id)}
        {@const record = selectedById.get(outcome.id)}
        <li>
          <b>{record ? describeReservation(record) : outcome.id}</b>
          <span>{outcome.reason ?? `已${verb}`}</span>
        </li>
      {/each}
    </ul>
  {:else}
    {#if loadError}
      <p role="alert">{loadError}</p>
      <Button variant="secondary" size="sm" onclick={() => load(pageOffset)}
        >重試</Button
      >
    {/if}
    <div class="request-list" aria-busy={loading}>
      <table aria-label="待審申請">
        <colgroup>
          <col class="check-col" />
          <col />
          <col />
          <col class="time-col" />
          <col class="count-col" />
          <col class="conflict-col" />
          <col class="toggle-col" />
        </colgroup>
        <thead>
          <tr>
            {#each headers as heading (heading)}
              <th scope="col"
                >{#if heading}{heading}{:else}<span class="sr-only"
                    >借用事由</span
                  >{/if}</th
              >
            {/each}
          </tr>
        </thead>
        <tbody>
          {#if !hasLoaded && loading}
            {#each { length: pageSize } as _, i (i)}
              <tr aria-hidden="true"
                >{#each headers as heading (heading)}<td
                    >{#if heading}<Bone w="80%" h={18} />{/if}</td
                  >{/each}</tr
              >
            {/each}
          {:else}
            {#each records as record (record.id)}
              {@const overlappingSelection = conflicts.has(record.id)}
              {@const occupied = record.conflicts?.some(
                (item) =>
                  item.status === "approved" || item.status === "checked_out",
              )}
              {@const waiting = record.conflicts?.some(
                (item) => item.status === "pending",
              )}
              {@const tone = occupied
                ? "busy"
                : overlappingSelection || waiting
                  ? "wait"
                  : "ok"}
              {@const conflictLabel = occupied
                ? "已有核准或使用中的借用"
                : overlappingSelection
                  ? "與目前勾選的申請重疊"
                  : waiting
                    ? "與待審申請重疊"
                    : "無衝突"}
              <!-- svelte-ignore a11y_click_events_have_key_events, a11y_no_noninteractive_element_interactions (The row's purpose button also opens the dialog from the keyboard.) -->
              <tr
                class="review-row"
                onclick={(event) => {
                  if (
                    (event.target as Element).closest(
                      "input, button, .conflict-lamp",
                    )
                  )
                    return;
                  event.currentTarget.querySelector("button")?.focus();
                  purposeRecord = record;
                }}
              >
                <td>
                  <input
                    type="checkbox"
                    aria-label="選取 {describeReservation(record)}"
                    checked={selectedById.has(record.id)}
                    onchange={(event) => {
                      if (event.currentTarget.checked)
                        selected = [...selected, record];
                      else unselect(record.id);
                    }}
                    disabled={selectionLocked}
                  />
                </td>
                <th scope="row">
                  <span class="cell-name"
                    >{record.user_name || record.user_id}</span
                  >
                </th>
                <td>
                  <span class="cell-name">{record.room_name || "教室借用"}</span
                  >
                </td>
                <td class="time-cell">
                  <span>{dateLabel.format(new Date(record.starts_at))}</span>
                  <span
                    >{formatTime(record.starts_at)}–{formatTime(
                      record.ends_at,
                    )}</span
                  >
                </td>
                <td>{record.attendees}</td>
                <td class="conflict-cell">
                  <!-- svelte-ignore a11y_no_noninteractive_tabindex -->
                  <span
                    class="conflict-lamp"
                    role="img"
                    tabindex="0"
                    aria-label={conflictLabel}
                    use:tooltip={conflictLabel}><Light {tone} size="sm" /></span
                  >
                </td>
                <td class="toggle-cell">
                  <button
                    type="button"
                    class="purpose-toggle"
                    aria-label="{record.user_name || record.user_id}的借用事由"
                    aria-haspopup="dialog"
                    onclick={() => (purposeRecord = record)}
                  >
                    <Icon name="chevron-right" size={18} />
                  </button>
                </td>
              </tr>
            {/each}
            {#each { length: pageSize - records.length } as _, i (i)}
              {@const emptyMessage =
                i === 0 && hasLoaded && !total && !loadError}
              <tr class="empty-row" aria-hidden={!emptyMessage}>
                <td colspan={headers.length}>
                  {#if emptyMessage}目前沒有符合篩選條件的待審申請。{/if}
                </td>
              </tr>
            {/each}
          {/if}
        </tbody>
      </table>
    </div>
    <div class="review-toolbar">
      <div class="selection">
        <Button
          size="sm"
          disabled={selectionLocked || !total}
          onclick={selectAll}>全選</Button
        >
        <Button
          variant="ghost"
          size="sm"
          disabled={selectingAll || submitting || !selected.length}
          onclick={() => {
            selected = [];
            submitError = "";
          }}>清除選取</Button
        >
        <span aria-live="polite">
          <button
            type="button"
            class="selection-count"
            aria-disabled={!conflicts.size || submitting}
            aria-haspopup={conflicts.size ? "dialog" : undefined}
            tabindex={conflicts.size && !submitting ? 0 : -1}
            onclick={() => {
              if (conflicts.size && !submitting) showConflicts = true;
            }}
          >
            已選 {selected.length} 筆申請
            <span
              class:conflict-hidden={!conflicts.size}
              aria-hidden={!conflicts.size}>（有衝突）</span
            >
          </button>
          {#if selectingAll}<span class="sr-only">正在全選待審申請</span>{/if}
        </span>
      </div>
      <Pager
        label="批次審核申請分頁"
        offset={pageOffset}
        limit={pageSize}
        {total}
        disabled={selectionLocked}
        onpage={(delta) => load(pageOffset + delta * pageSize)}
      />
    </div>

    <Field
      label="共同回覆理由（駁回時必填）"
      count={{ length: reason.length, max: 500 }}
      autoGrow={false}
    >
      <textarea
        rows="3"
        bind:value={reason}
        maxlength="500"
        disabled={submitting}></textarea>
    </Field>
    {#if submitError}<p role="alert">{submitError}</p>{/if}
    {#if submitting}<p role="status">正在處理已選申請…</p>{/if}
  {/if}

  {#snippet actions()}
    {#if !result}
      {@render reviewAction("approved", "核准所選", "board")}
      {@render reviewAction("rejected", "駁回所選", "danger")}
    {/if}
  {/snippet}
</ConfirmModal>

{#snippet reviewAction(
  decision: Decision,
  label: string,
  variant: "board" | "danger",
)}
  {@const blocked = blockedReason(decision)}
  {#if blocked}
    <!-- svelte-ignore a11y_no_noninteractive_tabindex (The disabled button cannot receive keyboard focus to show the tooltip.) -->
    <span
      class="disabled-action"
      role="group"
      aria-label={label}
      tabindex="0"
      use:tooltip={blocked}
    >
      <Button {variant} disabled>{label}</Button>
    </span>
  {:else}
    <Button {variant} onclick={() => review(decision)}>{label}</Button>
  {/if}
{/snippet}

{#if purposeRecord}
  {@const record = purposeRecord}
  <ConfirmModal
    open
    title="借用事由"
    cancelLabel="關閉"
    onclose={() => (purposeRecord = null)}
  >
    {#snippet summary()}
      <b>{describeReservation(record)}</b>
    {/snippet}
    <p class="purpose">{record.purpose}</p>
  </ConfirmModal>
{/if}

{#if showConflicts}
  <ConfirmModal
    open
    title="已選申請時段重疊"
    cancelLabel="關閉"
    onclose={() => (showConflicts = false)}
  >
    <p role="status">
      {#if conflicts.size}
        有 {conflicts.size} 筆已選申請的時段重疊。請調整選取後再核准。
      {:else}
        已選申請的時段已無重疊。
      {/if}
    </p>
    {#if conflicts.size}
      <ul class="conflict-list">
        {#each selected.filter((row) => conflicts.has(row.id)) as row (row.id)}
          {@const description = `${describeReservation(row)}–${formatTime(row.ends_at)}`}
          <li>
            <span>{description}</span>
            <Button
              size="sm"
              label="取消勾選 {description}"
              onclick={(event) =>
                removeConflict(row.id, event.currentTarget as HTMLElement)}
              >取消勾選</Button
            >
          </li>
        {/each}
      </ul>
    {/if}
  </ConfirmModal>
{/if}

<style>
  .review-toolbar,
  .selection {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 8px 12px;
  }
  .review-toolbar {
    justify-content: space-between;
  }
  .selection span {
    font-weight: 700;
  }
  .selection-count {
    border: 0;
    padding: 0;
    background: none;
    color: inherit;
    font: inherit;
    white-space: nowrap;
  }
  .selection-count[aria-haspopup="dialog"] {
    color: var(--gold-text);
    cursor: pointer;
    text-decoration: underline;
    text-underline-offset: 3px;
  }
  .conflict-hidden {
    visibility: hidden;
  }
  .request-list {
    flex: none;
  }
  table {
    width: 100%;
    border-collapse: collapse;
    table-layout: fixed;
  }
  .check-col {
    width: 54px;
  }
  .count-col {
    width: 48px;
  }
  .time-col {
    width: 29%;
  }
  .conflict-col {
    width: 52px;
  }
  .toggle-col {
    width: 48px;
  }
  th,
  td {
    height: 44px;
    padding: 0 6px;
    text-align: left;
    vertical-align: middle;
    border-bottom: 1px solid var(--line);
  }
  thead th {
    background: var(--sand);
    white-space: nowrap;
  }
  th:first-child,
  td:first-child,
  :is(th, td):nth-child(n + 5) {
    text-align: center;
  }
  .cell-name {
    display: block;
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
  }
  .time-cell span {
    white-space: nowrap;
  }
  input[type="checkbox"] {
    appearance: none;
    display: inline-grid;
    place-items: center;
    width: 24px;
    height: 24px;
    vertical-align: middle;
    border: var(--border) solid var(--board);
    border-radius: var(--radius);
    background: var(--paper);
    cursor: pointer;
  }
  input[type="checkbox"]:checked {
    background: var(--gold);
  }
  input[type="checkbox"]:checked::after {
    content: "";
    width: 7px;
    height: 12px;
    border: solid var(--board);
    border-width: 0 3px 3px 0;
    transform: translateY(-1px) rotate(45deg);
  }
  input[type="checkbox"]:disabled {
    opacity: 0.55;
    cursor: not-allowed;
  }
  .conflict-lamp {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    width: 24px;
    height: 24px;
  }
  .purpose-toggle {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    width: 28px;
    height: 28px;
    vertical-align: middle;
    border: 0;
    background: none;
    color: var(--board);
    cursor: pointer;
  }
  .purpose-toggle:hover {
    color: var(--gold-text);
  }
  input[type="checkbox"]:focus-visible,
  .disabled-action:focus-visible,
  .selection-count:focus-visible,
  .purpose-toggle:focus-visible {
    outline: 2px solid var(--gold-line);
    outline-offset: 2px;
  }
  .review-row:hover {
    background: var(--sand);
  }
  .review-row {
    cursor: pointer;
  }
  .empty-row td {
    text-align: left;
    color: var(--text-muted);
  }
  .disabled-action {
    display: inline-flex;
    cursor: not-allowed;
  }
  .disabled-action :global(button) {
    width: 100%;
    pointer-events: none;
  }
  .purpose {
    margin: 0;
    white-space: pre-wrap;
    overflow-wrap: anywhere;
  }
  .conflict-list {
    margin: 0;
    padding: 0;
    list-style: none;
  }
  .conflict-list li {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 12px;
    padding-block: 10px;
    border-top: 1px solid var(--line);
  }
  .conflict-list li span {
    overflow-wrap: anywhere;
  }
  .conflict-list :global(button) {
    flex: none;
  }
  .results {
    margin: 0;
    padding-inline-start: 20px;
  }
  .results li {
    margin: 6px 0;
  }
  .results span {
    display: block;
  }
  @media (max-width: 720px) {
    .request-list {
      font-size: 13px;
    }
    th,
    td {
      padding-inline: 3px;
    }
    .check-col,
    .count-col,
    .conflict-col,
    .toggle-col {
      width: 32px;
    }
    .time-col {
      width: 39%;
    }
    .time-cell {
      line-height: 1.2;
    }
    .time-cell span {
      display: block;
    }
    .review-toolbar > :global(nav) {
      margin-inline-start: auto;
    }
  }
</style>
