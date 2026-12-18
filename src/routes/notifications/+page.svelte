<script lang="ts">
  import {
    initialize,
    notices,
    notificationError,
    profile,
    ready,
    api,
    json,
    message,
    refreshNotifications,
    enablePush,
    pushStatus,
    type PushStatus,
  } from "#lib/api.ts";
  import { onMount } from "svelte";
  import Pager from "#lib/ui/Pager.svelte";
  import PagerBone from "#lib/ui/PagerBone.svelte";
  import {
    PAGE_SIZES,
    clampOffset,
    fitRows,
    skeletonRows,
    turnPage,
    saveSize,
    savedSize,
  } from "#lib/ui/paging.ts";
  import { formatDateTime } from "#lib/time.ts";
  import { noticeHref } from "#lib/ui/linked.ts";
  import Button from "#lib/ui/Button.svelte";
  import EmptyState from "#lib/ui/EmptyState.svelte";
  import PageTitle from "#lib/ui/PageTitle.svelte";
  import { motion } from "#lib/motion.ts";
  import Segmented from "#lib/ui/Segmented.svelte";
  import LoadingShape from "#lib/ui/LoadingShape.svelte";
  import { showToast } from "#lib/ui/toast.ts";

  let loading = $state(true);
  let busy = $state("");
  let filter = $state<"all" | "unread">("all");

  const unread = $derived($notices.filter((notice) => !notice.read_at));
  const filtered = $derived(filter === "unread" ? unread : $notices);
  const SIZE_KEY = "notifications-page-size";
  let limit = $state(savedSize(SIZE_KEY, PAGE_SIZES, 10));
  let offset = $state(0);
  const shown = $derived(
    filtered.slice(
      clampOffset(offset, limit, filtered.length),
      clampOffset(offset, limit, filtered.length) + limit,
    ),
  );

  // Push on this device. The prompt shows only while push is off and the
  // user has not said "不再提醒" here (kept in this browser only).
  const DISMISS_KEY = "push-prompt-dismissed";
  let status = $state<PushStatus | null>(null);
  let dismissed = $state(
    typeof localStorage !== "undefined" &&
      localStorage.getItem(DISMISS_KEY) === "1",
  );
  onMount(() => {
    void pushStatus().then((value) => (status = value));
  });
  function dismiss() {
    dismissed = true;
    try {
      localStorage.setItem(DISMISS_KEY, "1");
    } catch {
      // Private mode: hidden for this visit only.
    }
  }
  // Counts are unknown until the first load finishes; avoid a false "0".
  const count = (value: number) =>
    loading && !$notices.length ? "–" : String(value);

  $effect(() => {
    if ($profile?.id) void load();
    else loading = !$ready;
  });

  async function load() {
    loading = true;
    try {
      await initialize();
      if ($profile) await refreshNotifications().catch(() => {});
    } finally {
      loading = false;
    }
  }
  async function read(id: string) {
    busy = id;
    try {
      await api(`/notifications/${id}/read`, {
        method: "PATCH",
        body: json({}),
      });
      await refreshNotifications({ afterWrite: true });
    } catch (cause) {
      showToast(message(cause), "error");
    } finally {
      busy = "";
    }
  }
  // No bulk endpoint: marks each unread notice with the existing PATCH.
  async function readAll() {
    busy = "all";
    try {
      for (const notice of unread)
        await api(`/notifications/${notice.id}/read`, {
          method: "PATCH",
          body: json({}),
        });
      await refreshNotifications({ afterWrite: true });
      showToast("已全部標為已讀。");
    } catch (cause) {
      showToast(message(cause), "error");
      await refreshNotifications({ afterWrite: true }).catch(() => {});
    } finally {
      busy = "";
    }
  }
  async function push() {
    busy = "push";
    try {
      await enablePush();
      showToast("背景推播已啟用，你可以在此裝置接收借用狀態通知。");
    } catch (cause) {
      showToast(message(cause), "error");
    } finally {
      status = await pushStatus().catch(() => status);
      busy = "";
    }
  }
</script>

<svelte:head><title>通知中心 | 海大教室借用平台</title></svelte:head>

<PageTitle eyebrow="NOTICE BOARD・通知" title="通知中心">
  {#snippet actions()}
    {#if $profile && unread.length}
      <Button variant="secondary" disabled={!!busy} onclick={readAll}
        >{busy === "all" ? "處理中…" : "全部標為已讀"}</Button
      >
    {/if}
  {/snippet}
</PageTitle>

<div class="page">
  {#if !$profile && !loading}
    <EmptyState
      icon="bell"
      title="登入後查看通知"
      body="申請狀態變更時，消息會保存在通知中心。"
    >
      {#snippet actions()}<Button variant="primary" href="/login"
          >登入 / 註冊</Button
        >{/snippet}
    </EmptyState>
  {:else}
    {#if status === "off" && !dismissed}
      <section class="push" aria-label="裝置推播">
        <div>
          <strong>開啟推播，關掉網頁也收得到審核結果</strong>
          <p>
            瀏覽器會詢問是否允許通知。之後可到帳號頁的「此裝置推播」開關調整。
          </p>
        </div>
        <div class="push-actions">
          <Button variant="board" disabled={busy === "push"} onclick={push}
            >{busy === "push" ? "正在啟用…" : "開啟推播"}</Button
          >
          <button type="button" class="later" onclick={dismiss}
            >這台不再提醒</button
          >
        </div>
      </section>
    {/if}

    <div class="bar">
      <Segmented
        label="篩選通知"
        options={[
          { value: "all", label: `全部 ${count($notices.length)}` },
          { value: "unread", label: `未讀 ${count(unread.length)}` },
        ]}
        bind:value={filter}
        onchange={() => (offset = 0)}
      />
    </div>

    {#if $notificationError && $notices.length}
      <p class="refresh-error" role="status">
        通知更新失敗。{$notificationError}　稍後會自動重試。
      </p>
    {/if}

    <!-- Notices on hand (kept by the app) show at once; bones only before
         the first ones ever came. -->
    {#if loading && !$notices.length}
      <div class="paged">
        <PagerBone />
        <LoadingShape
          kind="notice"
          count={skeletonRows(limit, 0, 0, fitRows("notice"))}
          label="正在載入通知"
        />
        <PagerBone sizes={false} />
      </div>
    {:else if $notificationError && !$notices.length}
      <EmptyState
        icon="bell"
        tone="error"
        title="目前無法載入通知"
        body={$notificationError}
      >
        {#snippet actions()}<Button variant="primary" onclick={load}
            >重新載入</Button
          >{/snippet}
      </EmptyState>
    {:else if !shown.length}
      <EmptyState
        icon="bell"
        title={filter === "unread" ? "沒有未讀通知" : "目前沒有新消息"}
        body="借用申請與審核更新會顯示在這裡。"
      />
    {:else}
      <div class="paged">
        {@render pager(true)}
        <ol
          class="list notices"
          aria-label="通知列表"
          aria-live="polite"
          use:motion={{ kind: "results", key: filter }}
        >
          {#each shown as notice (notice.id)}
            <li
              class="notice"
              class:unread={!notice.read_at}
              data-motion="item"
            >
              <span
                class="dot"
                role="img"
                aria-label={notice.read_at ? "已讀" : "未讀"}
              ></span>
              <div class="body">
                <p class="title">
                  <b>{notice.title}</b>
                  {#if !notice.read_at}<span class="tag">未讀</span>{/if}
                </p>
                <p class="text">{notice.body}</p>
                <p class="meta">
                  <time datetime={notice.created_at}
                    >{formatDateTime(notice.created_at)}</time
                  >
                  {#if notice.reservation_id}<a
                      href={noticeHref(
                        { ...notice, reservation_id: notice.reservation_id },
                        $profile?.role === "admin",
                      )}>查看借用詳情 →</a
                    >{/if}
                </p>
              </div>
              {#if !notice.read_at}
                <Button
                  variant="ghost"
                  size="sm"
                  disabled={busy === notice.id || busy === "all"}
                  onclick={() => read(notice.id)}>標記已讀</Button
                >
              {/if}
            </li>
          {/each}
        </ol>
        <div class="foot">{@render pager(false)}</div>
      </div>
    {/if}
  {/if}
</div>

<!-- Above the list with the page size; below it, count and turns again. -->
{#snippet pager(top: boolean)}
  <Pager
    label={top ? "通知分頁" : "通知分頁（列表下方）"}
    offset={clampOffset(offset, limit, filtered.length)}
    {limit}
    total={filtered.length}
    unit="則"
    sizes={top ? PAGE_SIZES : undefined}
    onpage={(delta) => {
      const next = clampOffset(offset, limit, filtered.length) + delta * limit;
      void turnPage(".paged", () => {
        offset = next;
      });
    }}
    onsize={(size) => {
      limit = size;
      offset = 0;
      saveSize(SIZE_KEY, size);
    }}
  />
{/snippet}

<style>
  .page {
    display: flex;
    flex-direction: column;
    gap: 20px;
    margin-top: 24px;
  }
  .push {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    justify-content: space-between;
    gap: 12px 24px;
    padding: 18px 22px;
    background: var(--gold-pale);
    border: var(--border) solid var(--gold-line);
  }
  .push strong {
    font-size: 17px;
  }
  .push p {
    margin: 2px 0 0;
    font-size: 14px;
    color: var(--gold-deep);
  }
  .push-actions {
    display: flex;
    align-items: center;
    gap: 16px;
  }
  .later {
    padding: 0;
    border: 0;
    background: none;
    color: var(--gold-deep);
    font: inherit;
    font-size: 14px;
    font-weight: 700;
    text-decoration: underline;
    text-underline-offset: 3px;
    cursor: pointer;
  }
  .bar {
    display: flex;
  }
  .refresh-error {
    margin: 0;
    padding: 10px 12px;
    border-inline-start: 3px solid var(--danger);
    background: var(--sand);
    color: var(--danger);
    overflow-wrap: anywhere;
  }
  /* Pager, list, pager again: one block. */
  .paged {
    display: flex;
    flex-direction: column;
    gap: 16px;
  }
  .foot {
    display: flex;
    justify-content: flex-end;
  }
  .list {
    display: flex;
    flex-direction: column;
    gap: 10px;
    margin: 0;
    padding: 0;
    list-style: none;
  }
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
  .notice.unread {
    border-color: var(--board);
    border-left-color: var(--gold);
  }
  .dot {
    width: 12px;
    height: 12px;
    margin-top: 6px;
    border-radius: 50%;
    background: var(--lamp-off-halo);
    border: 2px solid var(--lamp-off);
  }
  .unread .dot {
    background: var(--gold);
    border-color: var(--gold-line);
  }
  .body {
    display: flex;
    flex-direction: column;
    gap: 4px;
    min-width: 0;
  }
  .title {
    display: flex;
    align-items: center;
    gap: 10px;
    margin: 0;
    font-size: 16px;
  }
  .notice:not(.unread) .title b {
    font-weight: 500;
    color: var(--text-soft);
  }
  .tag {
    padding: 0 8px;
    background: var(--board);
    color: var(--paper);
    font-size: 12px;
    font-weight: 700;
  }
  .text {
    margin: 0;
    color: var(--text-soft);
    overflow-wrap: anywhere;
  }
  .meta {
    display: flex;
    flex-wrap: wrap;
    gap: 16px;
    margin: 0;
    font-size: 13px;
    color: var(--text-muted);
  }
  .meta a {
    color: var(--gold-text);
    font-weight: 700;
    text-decoration: underline;
    text-underline-offset: 3px;
  }
</style>
