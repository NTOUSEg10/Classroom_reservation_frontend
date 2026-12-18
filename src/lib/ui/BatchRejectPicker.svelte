<script lang="ts">
  import { onMount } from "svelte";
  import { api, json, message } from "#lib/api.ts";
  import { formatDateTime, formatTime } from "#lib/time.ts";
  import type { Collection, Reservation } from "#lib/types.ts";
  import Button from "./Button.svelte";
  import ConfirmModal from "./ConfirmModal.svelte";
  import Field from "./Field.svelte";
  import Pager from "./Pager.svelte";
  import {
    addReservationRoomFilters,
    type ReservationRoomFilters,
  } from "./reservationRoomFilters";

  type BatchResult = { rejected_ids: string[]; skipped_ids: string[] };
  let {
    filters,
    onclose,
    oncomplete,
  }: {
    filters: ReservationRoomFilters;
    onclose: () => void;
    oncomplete: (result: BatchResult) => void;
  } = $props();

  const pageSize = 10;
  const maxSelection = 100;
  let open = $state(true);
  let records = $state<Reservation[]>([]);
  let selected = $state<string[]>([]);
  let expanded = $state<string | null>(null);
  let reason = $state("");
  let pageOffset = $state(0);
  let total = $state(0);
  let loading = $state(true);
  let submitting = $state(false);
  let loadError = $state("");
  let submitError = $state("");
  let active = true;

  onMount(() => {
    void load(0);
    return () => {
      active = false;
    };
  });

  async function load(offset: number) {
    loading = true;
    loadError = "";
    expanded = null;
    try {
      const params = addReservationRoomFilters(
        new URLSearchParams({
          status: "pending",
          limit: String(pageSize),
          offset: String(offset),
        }),
        filters,
      );
      const result = await api<Collection<Reservation>>(
        `/reservations?${params}`,
      );
      if (!active) return;
      records = result.items;
      total = result.total ?? result.items.length;
      pageOffset = offset;
    } catch (cause) {
      if (active) loadError = message(cause);
    } finally {
      if (active) loading = false;
    }
  }

  async function reject() {
    if (
      loading ||
      submitting ||
      selected.length < 2 ||
      reason.trim().length < 2
    )
      return;
    submitting = true;
    submitError = "";
    try {
      const result = await api<BatchResult>(
        "/admin/reservations/batch-reject",
        {
          method: "POST",
          body: json({ reservation_ids: selected, reason: reason.trim() }),
        },
      );
      if (active) oncomplete(result);
    } catch (cause) {
      if (active) submitError = message(cause);
    } finally {
      if (active) submitting = false;
    }
  }
</script>

<ConfirmModal
  bind:open
  wide
  title="批次駁回借用申請"
  confirmLabel="確認駁回 {selected.length} 筆"
  confirmVariant="danger"
  confirmDisabled={loading ||
    !!loadError ||
    selected.length < 2 ||
    reason.trim().length < 2}
  busy={submitting}
  onconfirm={reject}
  {onclose}
>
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

  {#if loading}
    <p role="status">正在載入待審申請…</p>
  {:else if loadError}
    <p role="alert">{loadError}</p>
    <Button variant="secondary" size="sm" onclick={() => load(pageOffset)}
      >重試</Button
    >
  {:else if !total}
    <p>目前沒有符合篩選條件的待審申請。</p>
  {:else}
    <ul class="requests">
      {#each records as record (record.id)}
        <li>
          <input
            type="checkbox"
            aria-label="選取 {record.user_name || record.user_id} 的借用申請"
            checked={selected.includes(record.id)}
            onchange={(event) =>
              (selected = event.currentTarget.checked
                ? [...selected, record.id]
                : selected.filter((id) => id !== record.id))}
            disabled={submitting ||
              (selected.length >= maxSelection &&
                !selected.includes(record.id))}
          />
          <button
            type="button"
            class="request"
            aria-expanded={expanded === record.id}
            aria-controls="batch-purpose-{record.id}"
            onclick={() =>
              (expanded = expanded === record.id ? null : record.id)}
          >
            <b
              >{record.user_name || record.user_id}・{record.room_name ||
                "教室借用"}</b
            >
            <span
              >{formatDateTime(record.starts_at)}–{formatTime(
                record.ends_at,
              )}・{record.attendees} 人</span
            >
            <span class="toggle"
              >{expanded === record.id ? "收合事由" : "展開事由"}</span
            >
          </button>
          <p id="batch-purpose-{record.id}" hidden={expanded !== record.id}>
            {record.purpose}
          </p>
        </li>
      {/each}
    </ul>
    <Pager
      label="批次駁回申請分頁"
      offset={pageOffset}
      limit={pageSize}
      {total}
      disabled={submitting}
      onpage={(delta) => load(pageOffset + delta * pageSize)}
    />
  {/if}

  <Field
    label="共同拒絕原因（必填）"
    count={{ length: reason.length, max: 500 }}
  >
    <textarea rows="3" bind:value={reason} maxlength="500" disabled={submitting}
    ></textarea>
  </Field>
  {#if submitError}<p role="alert">{submitError}</p>{/if}
</ConfirmModal>

<style>
  .selection {
    display: flex;
    align-items: center;
    gap: 12px;
  }
  .requests {
    list-style: none;
    margin: 0;
    padding: 0;
    border-top: 1px solid var(--line);
  }
  li {
    display: grid;
    grid-template-columns: auto minmax(0, 1fr);
    align-items: start;
    gap: 0 12px;
    padding: 10px 0;
    border-bottom: 1px solid var(--line);
  }
  input {
    width: 18px;
    height: 18px;
    margin-top: 3px;
  }
  .request {
    display: flex;
    flex-wrap: wrap;
    align-items: baseline;
    text-align: left;
    gap: 4px 10px;
    cursor: pointer;
  }
  .toggle {
    text-decoration: underline;
    text-underline-offset: 3px;
  }
  li p {
    grid-column: 2;
    margin: 8px 0 0;
    white-space: pre-wrap;
    overflow-wrap: anywhere;
  }
</style>
