<script lang="ts">
  import { onMount, untrack } from "svelte";
  import { api, json, message } from "#lib/api.ts";
  import { formatDateTime, formatTime } from "#lib/time.ts";
  import type { Collection, Reservation } from "#lib/types.ts";
  import Bone from "./Bone.svelte";
  import Button from "./Button.svelte";
  import ConfirmModal from "./ConfirmModal.svelte";
  import Field from "./Field.svelte";
  import Pager from "./Pager.svelte";
  import ReservationRoomFilterForm from "./ReservationRoomFilterForm.svelte";
  import {
    addReservationRoomFilters,
    type ReservationRoomFilters,
  } from "./reservationRoomFilters";

  type Decision = "approved" | "rejected";
  type Outcome = { id: string; reason?: string };
  let {
    filters,
    buildings,
    onclose,
    oncomplete,
  }: {
    filters: ReservationRoomFilters;
    buildings: string[];
    onclose: () => void;
    oncomplete: () => void;
  } = $props();

  const pageSize = 10;
  const maxSelection = 100;
  const initialFilters = untrack(() => ({ ...filters }));
  let modalFilters = $state(initialFilters);
  let open = $state(true);
  let records = $state<Reservation[]>([]);
  let selected = $state<Reservation[]>([]);
  let expanded = $state<string | null>(null);
  let reason = $state("");
  let pageOffset = $state(0);
  let total = $state(0);
  let loading = $state(true);
  let hasLoaded = $state(false);
  let submitting = $state(false);
  let loadError = $state("");
  let submitError = $state("");
  let result = $state<{ decision: Decision; outcomes: Outcome[] } | null>(null);
  let active = true;
  let loadGeneration = 0;
  const selectedIds = $derived(new Set(selected.map((row) => row.id)));
  const conflicts = $derived.by(() => {
    const ids = new Set<string>();
    for (const [index, row] of selected.entries()) {
      for (const other of selected.slice(index + 1)) {
        if (
          row.room_id === other.room_id &&
          Date.parse(row.starts_at) < Date.parse(other.ends_at) &&
          Date.parse(other.starts_at) < Date.parse(row.ends_at)
        ) {
          ids.add(row.id);
          ids.add(other.id);
        }
      }
    }
    return ids;
  });
  const headers = [
    "選取",
    "申請人",
    "教室",
    "時段",
    "人數",
    "衝突狀態",
    "事由",
  ];

  onMount(() => {
    void load(0);
    return () => {
      active = false;
    };
  });

  async function load(offset: number) {
    const generation = ++loadGeneration;
    loading = true;
    loadError = "";
    try {
      const params = addReservationRoomFilters(
        new URLSearchParams({
          status: "pending",
          limit: String(pageSize),
          offset: String(offset),
        }),
        modalFilters,
      );
      const response = await api<Collection<Reservation>>(
        `/reservations?${params}`,
      );
      if (!active || generation !== loadGeneration) return;
      records = response.items;
      total = response.total ?? response.items.length;
      pageOffset = offset;
      expanded = null;
      hasLoaded = true;
    } catch (cause) {
      if (active && generation === loadGeneration) loadError = message(cause);
    } finally {
      if (active && generation === loadGeneration) loading = false;
    }
  }

  function applyFilters(next: ReservationRoomFilters) {
    modalFilters = next;
    selected = [];
    submitError = "";
    pageOffset = 0;
    void load(0);
  }

  function unselect(id: string) {
    selected = selected.filter((row) => row.id !== id);
    submitError = "";
  }

  function canSubmit(decision: Decision) {
    if (loading || !!loadError || submitting) return false;
    return decision === "approved"
      ? selected.length > 0 && !conflicts.size
      : selected.length >= 2 && reason.trim().length >= 2;
  }

  async function review(decision: Decision) {
    if (!canSubmit(decision)) return;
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

  const summary = (row: Reservation) =>
    `${row.user_name || row.user_id}・${row.room_name || "教室借用"}・${formatDateTime(row.starts_at)}`;
</script>

<ConfirmModal
  bind:open
  wide
  title={result ? "批次審核結果" : "批次審核借用申請"}
  busy={submitting}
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
        {@const record = selected.find((row) => row.id === outcome.id)}
        <li>
          <b>{record ? summary(record) : outcome.id}</b>
          <span>{outcome.reason ?? `已${verb}`}</span>
        </li>
      {/each}
    </ul>
  {:else}
    <ReservationRoomFilterForm
      filters={modalFilters}
      {buildings}
      disabled={submitting}
      onapply={applyFilters}
    />
    <div class="selection">
      <span aria-live="polite">已選 {selected.length} 筆申請</span>
      {#if selected.length}
        <Button
          variant="secondary"
          size="sm"
          disabled={submitting}
          onclick={() => (selected = [])}>清除選取</Button
        >
      {/if}
    </div>

    {#if conflicts.size}
      <div class="conflicts">
        <p role="status">
          勾選的申請有時段重疊。請取消勾選其中一筆，再送出核准。
        </p>
        <ul>
          {#each selected.filter( (row) => conflicts.has(row.id) ) as row (row.id)}
            <li>
              <Button
                variant="secondary"
                size="sm"
                disabled={submitting}
                onclick={() => unselect(row.id)}>取消勾選 {summary(row)}</Button
              >
            </li>
          {/each}
        </ul>
      </div>
    {/if}

    {#if loadError}
      <p role="alert">{loadError}</p>
      <Button variant="secondary" size="sm" onclick={() => load(pageOffset)}
        >重試</Button
      >
    {/if}
    {#if hasLoaded && !total}
      <p>目前沒有符合篩選條件的待審申請。</p>
    {:else if hasLoaded || loading}
      <div class="request-list" aria-busy={loading}>
        <table aria-label="待審申請">
          <colgroup>
            <col class="check-col" />
            <col />
            <col />
            <col class="time-col" />
            <col class="count-col" />
            <col />
            <col class="purpose-col" />
          </colgroup>
          <thead
            ><tr
              >{#each headers as heading (heading)}<th scope="col">{heading}</th
                >{/each}</tr
            ></thead
          >
          <tbody>
            {#if !hasLoaded}
              {#each Array(6) as _, i (i)}
                <tr aria-hidden="true"
                  >{#each headers as heading (heading)}<td
                      ><Bone w="80%" h={18} /></td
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
                <tr>
                  <td>
                    <input
                      type="checkbox"
                      aria-label="選取 {summary(record)}"
                      checked={selectedIds.has(record.id)}
                      onchange={(event) => {
                        if (event.currentTarget.checked)
                          selected = [...selected, record];
                        else unselect(record.id);
                      }}
                      disabled={submitting ||
                        loading ||
                        !!loadError ||
                        (selected.length >= maxSelection &&
                          !selectedIds.has(record.id))}
                    />
                  </td>
                  <th scope="row">{record.user_name || record.user_id}</th>
                  <td>{record.room_name || "教室借用"}</td>
                  <td
                    >{formatDateTime(record.starts_at)}–{formatTime(
                      record.ends_at,
                    )}</td
                  >
                  <td>{record.attendees}</td>
                  <td class:warning={overlappingSelection || occupied}>
                    {overlappingSelection
                      ? "與勾選重疊"
                      : occupied
                        ? "時段已占用"
                        : "—"}
                  </td>
                  <td>
                    <button
                      type="button"
                      class="purpose-toggle"
                      aria-expanded={expanded === record.id}
                      aria-controls="batch-purpose-{record.id}"
                      onclick={() =>
                        (expanded = expanded === record.id ? null : record.id)}
                    >
                      {expanded === record.id ? "收合" : "展開"}
                    </button>
                  </td>
                </tr>
                <tr
                  id="batch-purpose-{record.id}"
                  hidden={expanded !== record.id}
                >
                  <td colspan={headers.length}
                    ><p class="purpose">{record.purpose}</p></td
                  >
                </tr>
              {/each}
            {/if}
          </tbody>
        </table>
      </div>
      {#if !hasLoaded}
        <Bone w={140} h={20} />
      {:else}
        <Pager
          label="批次審核申請分頁"
          offset={pageOffset}
          limit={pageSize}
          {total}
          disabled={submitting || loading || !!loadError}
          onpage={(delta) => load(pageOffset + delta * pageSize)}
        />
      {/if}
    {/if}

    <Field
      label="共同駁回理由（駁回時必填）"
      count={{ length: reason.length, max: 500 }}
    >
      <textarea
        rows="2"
        bind:value={reason}
        maxlength="500"
        disabled={submitting}></textarea>
    </Field>
    {#if submitError}<p role="alert">{submitError}</p>{/if}
    {#if submitting}<p role="status">正在處理已選申請…</p>{/if}
  {/if}

  {#snippet actions()}
    {#if !result}
      <Button
        variant="board"
        disabled={!canSubmit("approved")}
        onclick={() => review("approved")}>核准所選</Button
      >
      <Button
        variant="danger"
        disabled={!canSubmit("rejected")}
        onclick={() => review("rejected")}>駁回所選</Button
      >
    {/if}
  {/snippet}
</ConfirmModal>

<style>
  .selection {
    display: flex;
    align-items: center;
    gap: 12px;
  }
  .request-list {
    overflow-x: auto;
  }
  table {
    width: 100%;
    min-width: 570px;
    border-collapse: collapse;
    table-layout: fixed;
  }
  .check-col,
  .count-col {
    width: 42px;
  }
  .time-col {
    width: 29%;
  }
  .purpose-col {
    width: 56px;
  }
  th,
  td {
    height: 42px;
    padding: 6px;
    text-align: left;
    vertical-align: middle;
    overflow-wrap: anywhere;
    border-bottom: 1px solid var(--line);
  }
  thead th {
    background: var(--sand);
  }
  .purpose-toggle {
    text-decoration: underline;
    cursor: pointer;
  }
  .purpose {
    margin: 0;
    padding: 4px;
    white-space: pre-wrap;
    overflow-wrap: anywhere;
  }
  .warning,
  .conflicts {
    color: var(--lamp-busy-text);
  }
  .conflicts ul,
  .results {
    margin: 0;
    padding-inline-start: 20px;
  }
  .conflicts li,
  .results li {
    margin: 6px 0;
  }
  .results span {
    display: block;
  }
</style>
