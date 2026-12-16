<script lang="ts">
  import { onDestroy } from "svelte";
  import {
    api,
    initialize,
    profile,
    session,
    ready,
    json,
    message,
  } from "$lib/api";
  import { formatDateTime, formatTime, dateInput } from "$lib/time";
  import type { Reservation, Collection } from "$lib/types";
  import Button from "$lib/ui/Button.svelte";
  import ConfirmModal from "$lib/ui/ConfirmModal.svelte";
  import EmptyState from "$lib/ui/EmptyState.svelte";
  import Light from "$lib/ui/Light.svelte";
  import PageTitle from "$lib/ui/PageTitle.svelte";
  import { motion } from "$lib/motion";
  import LoadingShape from "$lib/ui/LoadingShape.svelte";
  import Tabs from "$lib/ui/Tabs.svelte";
  import Toast from "$lib/ui/Toast.svelte";
  import { lampForStatus } from "$lib/ui/lamps";
  import { shortDate, weekdayLabel } from "$lib/ui/dates";
  import Pager from "$lib/ui/Pager.svelte";
  import Select from "$lib/ui/Select.svelte";
  import {
    PAGE_SIZES,
    clampOffset,
    revealTop,
    saveSize,
    savedSize,
  } from "$lib/ui/paging";
  import {
    RESERVATION_SORTS,
    sortReservations,
    type ReservationSort,
  } from "$lib/ui/reservationSort";

  type Filter =
    | "all"
    | "pending"
    | "approved"
    | "checked_out"
    | "completed"
    | "rejected"
    | "cancelled";

  // The whole list for the tab is loaded, so it can be sorted any way
  // (the server only orders by request time) and paged here.
  let all = $state<Reservation[]>([]);
  let offset = $state(0);
  const SIZE_KEY = "reservations-page-size";
  const SORT_KEY = "reservations-sort";
  let limit = $state(savedSize(SIZE_KEY, PAGE_SIZES, 10));
  let sort = $state<ReservationSort>(
    (typeof localStorage !== "undefined" &&
      (RESERVATION_SORTS.find(
        (item) => item.value === localStorage.getItem(SORT_KEY),
      )?.value as ReservationSort | undefined)) ||
      "upcoming",
  );
  const sorted = $derived(sortReservations(all, sort));
  const total = $derived(sorted.length);
  const records = $derived(sorted.slice(offset, offset + limit));
  let status = $state<Filter>("all");
  let loading = $state(true);
  let busy = $state("");
  let error = $state("");
  let success = $state("");
  let target = $state<Reservation | null>(null);
  let confirmOpen = $state(false);
  let generation = 0;
  let active = true;
  let toastTimer: ReturnType<typeof setTimeout> | undefined;

  const tabs: { id: Filter; label: string }[] = [
    { id: "all", label: "全部" },
    { id: "pending", label: "審核中" },
    { id: "approved", label: "已核准" },
    { id: "checked_out", label: "使用中" },
    { id: "completed", label: "已歸還" },
    { id: "rejected", label: "已拒絕" },
    { id: "cancelled", label: "已取消" },
  ];

  onDestroy(() => {
    active = false;
    generation++;
    clearTimeout(toastTimer);
  });
  $effect(() => {
    if ($profile?.id) void load();
    else loading = !$ready;
  });

  async function load() {
    if (!active) return;
    const current = ++generation;
    loading = true;
    error = "";
    try {
      await initialize();
      const owner = $session?.user.id;
      if (!active || current !== generation || !$profile || !owner) return;
      const items: Reservation[] = [];
      // 100 a request (the server's cap), at most 1000 records.
      for (let from = 0; from < 1000; from += 100) {
        const params = new URLSearchParams({
          limit: "100",
          offset: String(from),
        });
        if (status !== "all") params.set("status", status);
        const result = await api<Collection<Reservation>>(
          `/reservations?${params}`,
        );
        if (!active || current !== generation) return;
        items.push(...result.items);
        if (
          result.items.length < 100 ||
          items.length >= (result.total ?? Infinity)
        )
          break;
      }
      if (active && current === generation && $session?.user.id === owner) {
        all = items;
        offset = clampOffset(offset, limit, items.length);
      }
    } catch (cause) {
      if (active && current === generation) error = message(cause);
    } finally {
      if (active && current === generation) loading = false;
    }
  }

  function changeTab() {
    offset = 0;
    void load();
  }
  function page(delta: number) {
    offset = Math.max(0, offset + delta * limit);
    revealTop(".records");
  }
  function setSize(size: number) {
    limit = size;
    offset = 0;
    saveSize(SIZE_KEY, size);
  }
  function setSort(next: ReservationSort) {
    offset = 0;
    try {
      localStorage.setItem(SORT_KEY, next);
    } catch {
      // not remembered
    }
  }
  function askCancel(record: Reservation) {
    target = record;
    confirmOpen = true;
  }
  async function cancel() {
    if (!target) return;
    const id = target.id;
    busy = id;
    error = "";
    try {
      await api(`/reservations/${id}/status`, {
        method: "PATCH",
        body: json({ status: "cancelled" }),
      });
      confirmOpen = false;
      await load();
      success = "借用申請已取消。";
      clearTimeout(toastTimer);
      toastTimer = setTimeout(() => (success = ""), 4000);
    } catch (cause) {
      confirmOpen = false;
      error = message(cause);
    } finally {
      busy = "";
    }
  }
  const day = (iso: string) => dateInput(new Date(iso));
  const cancellable = (record: Reservation) =>
    record.status === "pending" || record.status === "approved";
  // Admin note and key times folded into one line (full text on hover).
  const noteOf = (record: Reservation) =>
    [
      record.decision_reason && `管理員說明：${record.decision_reason}`,
      record.key_handed_at &&
        `交付鑰匙：${formatDateTime(record.key_handed_at)}`,
      record.key_returned_at &&
        `歸還鑰匙：${formatDateTime(record.key_returned_at)}`,
    ]
      .filter(Boolean)
      .join("・");
</script>

<svelte:head><title>我的借用 | 海大教室借用平台</title></svelte:head>

<PageTitle eyebrow="MY RESERVATIONS・我的借用" title="我的借用">
  {#snippet actions()}<Button variant="primary" href="/">＋ 借一間教室</Button
    >{/snippet}
</PageTitle>

<div class="page">
  {#if error}
    <p class="flash" role="alert">
      {error}<button type="button" onclick={load}>重新載入</button>
    </p>
  {/if}

  {#if !$profile && !loading}
    <EmptyState
      icon="calendar"
      title="登入後查看借用紀錄"
      body="每筆申請、審核結果與鑰匙交還情況都會保存在這裡。"
    >
      {#snippet actions()}<Button variant="primary" href="/login"
          >登入 / 註冊</Button
        >{/snippet}
    </EmptyState>
  {:else}
    <Tabs label="借用狀態" {tabs} bind:value={status} onchange={changeTab}>
      {#snippet end()}
        <span class="sort"
          >排序<Select
            label="排序方式"
            options={RESERVATION_SORTS}
            bind:value={sort}
            onchange={setSort}
            plain
          /></span
        >
      {/snippet}
    </Tabs>

    {#if loading}
      <LoadingShape kind="record" count={3} label="正在載入借用紀錄" />
    {:else if !records.length}
      <div class="list">
        <EmptyState
          icon="calendar"
          title={status === "all"
            ? "還沒有借用紀錄"
            : `沒有「${tabs.find((tab) => tab.id === status)?.label}」的借用`}
          body="選擇適合的教室與時段，開始你的第一筆借用。"
        >
          {#snippet actions()}<Button variant="primary" href="/"
              >查詢教室</Button
            >{/snippet}
        </EmptyState>
      </div>
    {:else}
      <ol
        class="list records"
        aria-label="借用紀錄"
        use:motion={{
          kind: "results",
          key: `${status}:${records.map((record) => record.id).join()}`,
        }}
      >
        {#each records as record (record.id)}
          {@const lamp = lampForStatus(record.status)}
          {@const date = day(record.starts_at)}
          {@const meta = `${record.mode === "immediate" ? "即時借用" : "預約借用"}・${record.purpose}・${record.attendees} 人`}
          {@const note = noteOf(record)}
          <li class="res" class:faded={lamp.tone === "off"} data-motion="item">
            <div class="when">
              <span class="wk">{weekdayLabel(date)}</span>
              <span class="figure md">{date.slice(5).replace("-", "/")}</span>
            </div>
            <div class="what">
              <p class="title">
                <b>{record.room_name || "教室借用"}</b>
                <span class="time"
                  ><span class="figure">{formatTime(record.starts_at)}</span
                  >–<span class="figure">{formatTime(record.ends_at)}</span
                  ></span
                >
              </p>
              <p class="meta" title={meta}>{meta}</p>
              <!-- One note line on every card, empty or not, so all states share a height. -->
              <p class="note" title={note || undefined} aria-hidden={!note}>
                {note || "\u00a0"}
              </p>
            </div>
            <div class="state">
              {#if cancellable(record)}
                <Button
                  variant="ghost"
                  size="sm"
                  disabled={busy === record.id}
                  onclick={() => askCancel(record)}>取消借用</Button
                >
              {/if}
              <Light
                tone={lamp.tone}
                label={lamp.label}
                detail={lamp.detail}
                pulse={lamp.pulse}
              />
            </div>
          </li>
        {/each}
      </ol>
      <div class="pager">
        <Pager
          label="借用紀錄分頁"
          {offset}
          {limit}
          {total}
          sizes={PAGE_SIZES}
          onpage={page}
          onsize={setSize}
        />
      </div>
      <p class="hint">
        審核中與已核准的借用可在這裡取消；交付鑰匙後需由管理員處理。
      </p>
    {/if}
  {/if}
</div>

{#snippet cancelSummary()}
  {#if target}
    <p class="confirm-line"><b>{target.room_name || "教室借用"}</b></p>
    <p class="confirm-line">
      {shortDate(day(target.starts_at))}・<b class="figure"
        >{formatTime(target.starts_at)}</b
      >–<b class="figure">{formatTime(target.ends_at)}</b>
    </p>
    <p class="confirm-line">
      {target.purpose}・<b class="figure">{target.attendees}</b> 人
    </p>
  {/if}
{/snippet}

<ConfirmModal
  bind:open={confirmOpen}
  eyebrow="CONFIRM・確認"
  title="確定取消這筆借用？"
  summary={cancelSummary}
  confirmLabel="確定取消"
  confirmVariant="danger"
  cancelLabel="保留借用"
  busy={!!busy}
  onconfirm={cancel}
>
  <p class="modal-note">
    取消後時段會釋出給其他人，無法復原；要再借需重新申請。
  </p>
</ConfirmModal>

{#if success}
  <Toast message={success} tone="ok" ondismiss={() => (success = "")} />
{/if}

<style>
  .page {
    display: flex;
    flex-direction: column;
    gap: 20px;
    margin-top: 24px;
  }
  .flash {
    display: flex;
    align-items: center;
    gap: 12px;
    margin: 0;
    padding: 12px 16px;
    background: var(--lamp-busy-halo);
    color: var(--lamp-busy-text);
    border-left: 4px solid var(--lamp-busy);
    font-weight: 700;
  }
  .flash button {
    margin-left: auto;
    border: 1px solid currentColor;
    border-radius: var(--radius);
    background: var(--paper);
    color: inherit;
    font: inherit;
    padding: 4px 12px;
    cursor: pointer;
  }
  .list {
    display: flex;
    flex-direction: column;
    gap: 12px;
  }
  .records {
    margin: 0;
    padding: 0;
    list-style: none;
  }
  .res {
    display: grid;
    grid-template-columns: 96px minmax(0, 1fr) auto;
    height: var(--record-height);
    background: var(--paper);
    border: var(--border) solid var(--board);
  }
  .res.faded {
    border-color: var(--line-strong);
  }
  .when {
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    gap: 4px;
    padding: 14px 8px;
    background: var(--board);
    color: var(--paper);
  }
  .faded .when {
    background: var(--board-line);
  }
  .wk {
    font-size: 13px;
    color: var(--board-muted);
  }
  .faded .wk {
    color: var(--paper);
  }
  .md {
    font-size: 30px;
  }
  .what {
    display: flex;
    flex-direction: column;
    gap: 4px;
    padding: 14px 20px;
    min-width: 0;
  }
  .title {
    display: flex;
    flex-wrap: nowrap;
    overflow: hidden;
    align-items: baseline;
    gap: 4px 14px;
    margin: 0;
    font-size: 17px;
  }
  .time .figure {
    font-size: 22px;
  }
  /* Single lines with ellipsis: every card keeps the same height. */
  .meta,
  .note {
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  .meta {
    margin: 0;
    color: var(--text-soft);
  }
  .note {
    margin: 0;
    font-size: 13px;
    color: var(--text-muted);
  }
  .state {
    display: flex;
    align-items: center;
    justify-content: flex-end;
    gap: 14px;
    padding: 14px 20px;
  }
  .pager {
    display: flex;
    align-items: center;
    justify-content: flex-end;
    gap: 10px;
    font-weight: 700;
  }
  .sort {
    display: flex;
    align-items: center;
    gap: 10px;
    font-size: 14px;
    font-weight: 700;
  }
  /* The word 排序 beside it names the control; its own label is for readers. */
  .sort :global(.field-label) {
    position: absolute;
    width: 1px;
    height: 1px;
    overflow: hidden;
    clip-path: inset(50%);
    white-space: nowrap;
  }
  .hint {
    margin: 0;
    font-size: 13px;
    color: var(--text-muted);
  }
  .confirm-line {
    margin: 0;
  }
  .confirm-line .figure {
    font-size: 20px;
  }
  .modal-note {
    margin: 0;
    font-size: 14px;
    color: var(--text-soft);
  }
</style>
