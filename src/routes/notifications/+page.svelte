<script lang="ts">
  import {
    initialize,
    notices,
    profile,
    api,
    json,
    message,
    refreshNotifications,
    enablePush,
  } from "$lib/api";
  import { formatDateTime } from "$lib/time";
  import Button from "$lib/ui/Button.svelte";
  import EmptyState from "$lib/ui/EmptyState.svelte";
  import PageTitle from "$lib/ui/PageTitle.svelte";
  import { motion } from "$lib/motion";
  import Segmented from "$lib/ui/Segmented.svelte";
  import LoadingShape from "$lib/ui/LoadingShape.svelte";
  import Toast from "$lib/ui/Toast.svelte";

  let loading = $state(true);
  let busy = $state("");
  let error = $state("");
  let success = $state("");
  let filter = $state<"all" | "unread">("all");
  let toastTimer: ReturnType<typeof setTimeout> | undefined;

  const unread = $derived($notices.filter((notice) => !notice.read_at));
  const shown = $derived(filter === "unread" ? unread : $notices);
  // Counts are unknown until the first load finishes; avoid a false "0".
  const count = (value: number) =>
    loading && !$notices.length ? "–" : String(value);

  $effect(() => {
    if ($profile?.id) void load();
    else loading = false;
  });
  $effect(() => () => clearTimeout(toastTimer));

  function toast(text: string) {
    success = text;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => (success = ""), 4000);
  }
  async function load() {
    loading = true;
    error = "";
    try {
      await initialize();
      if ($profile) await refreshNotifications();
    } catch (cause) {
      error = message(cause);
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
      await refreshNotifications();
    } catch (cause) {
      error = message(cause);
    } finally {
      busy = "";
    }
  }
  // No bulk endpoint: marks each unread notice with the existing PATCH.
  async function readAll() {
    busy = "all";
    error = "";
    try {
      for (const notice of unread)
        await api(`/notifications/${notice.id}/read`, {
          method: "PATCH",
          body: json({}),
        });
      await refreshNotifications();
      toast("已全部標為已讀。");
    } catch (cause) {
      error = message(cause);
      await refreshNotifications().catch(() => {});
    } finally {
      busy = "";
    }
  }
  async function push() {
    busy = "push";
    error = "";
    try {
      await enablePush();
      toast("背景推播已啟用，你可以在此裝置接收借用狀態通知。");
    } catch (cause) {
      error = message(cause);
    } finally {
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
  {#if error}<p class="flash" role="alert">{error}</p>{/if}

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
    <section class="push" aria-label="裝置推播">
      <div>
        <strong>開啟推播，關掉網頁也收得到審核結果</strong>
        <p>瀏覽器會詢問是否允許通知。</p>
      </div>
      <Button variant="board" disabled={busy === "push"} onclick={push}
        >{busy === "push" ? "正在啟用…" : "開啟推播"}</Button
      >
    </section>

    <div class="bar">
      <Segmented
        label="篩選通知"
        options={[
          { value: "all", label: `全部 ${count($notices.length)}` },
          { value: "unread", label: `未讀 ${count(unread.length)}` },
        ]}
        bind:value={filter}
      />
      <Button variant="secondary" disabled={loading} onclick={load}
        >重新整理</Button
      >
    </div>

    {#if loading}
      <LoadingShape kind="notice" count={3} label="正在載入通知" />
    {:else if !shown.length}
      <EmptyState
        icon="bell"
        title={filter === "unread" ? "沒有未讀通知" : "目前沒有新消息"}
        body="借用申請與審核更新會顯示在這裡。"
      />
    {:else}
      <ol
        class="list notices"
        aria-label="通知列表"
        aria-live="polite"
        use:motion={{ kind: "results", key: filter }}
      >
        {#each shown as notice (notice.id)}
          <li class="notice" class:unread={!notice.read_at} data-motion="item">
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
                {#if notice.reservation_id}<a href="/reservations"
                    >查看借用紀錄 →</a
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
    {/if}
  {/if}
</div>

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
    margin: 0;
    padding: 12px 16px;
    background: var(--lamp-busy-halo);
    color: var(--lamp-busy-text);
    border-left: 4px solid var(--lamp-busy);
    font-weight: 700;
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
  .bar {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 12px;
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
