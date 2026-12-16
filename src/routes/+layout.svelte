<script lang="ts">
  import "@fontsource/noto-sans-tc/400.css";
  import "@fontsource/noto-sans-tc/500.css";
  import "@fontsource/noto-sans-tc/700.css";
  import "@fontsource/noto-sans-tc/900.css";
  import "@fontsource/barlow-condensed/500.css";
  import "@fontsource/barlow-condensed/600.css";
  import "@fontsource/barlow-condensed/700.css";
  import "$lib/styles/tokens.css";
  import "../app.css";
  import "$lib/styles/ui.css";
  import { onMount } from "svelte";
  import { page } from "$app/state";
  import {
    initialize,
    identity,
    session,
    profile,
    notices,
    config,
    connectionError,
    signOut,
    enablePush,
    pushStatus,
    message,
    reconnect,
  } from "$lib/api";
  import AppHeader from "$lib/ui/AppHeader.svelte";
  import ConfirmModal from "$lib/ui/ConfirmModal.svelte";
  import { motion } from "$lib/motion";
  let { children } = $props();
  let logoutError = $state("");
  const unread = $derived($notices.filter((item) => !item.read_at).length);
  const roleLabel = $derived(
    $profile
      ? $profile.role === "admin"
        ? "管理員"
        : "借用人"
      : $identity?.onboarding_required
        ? "待完成資料"
        : "待確認身分",
  );
  // Signed back in on a device that had allowed notifications but has no
  // subscription now (sign-out ends it): ask once per sign-in whether to
  // turn push back on. Nothing about the account is kept after sign-out;
  // the browser's permission is the only hint.
  let askPush = $state(false);
  let enablingPush = $state(false);
  let askedFor: string | null = null;
  $effect(() => {
    const id = $session?.user.id;
    if (!id || !$profile || askedFor === id) return;
    askedFor = id;
    if (typeof Notification === "undefined") return;
    if (Notification.permission !== "granted") return;
    try {
      if (localStorage.getItem("push-prompt-dismissed") === "1") return;
    } catch {
      // storage blocked: still ask
    }
    void pushStatus().then((status) => {
      if (status === "off" && $session?.user.id === id) askPush = true;
    });
  });
  async function turnPushOn() {
    enablingPush = true;
    try {
      await enablePush();
    } catch (cause) {
      logoutError = message(cause);
    } finally {
      enablingPush = false;
      askPush = false;
    }
  }
  onMount(() => {
    void initialize();
  });
  // 登出 asks first: it also stops push on this device.
  let confirmLogout = $state(false);
  let loggingOut = $state(false);
  async function logout() {
    logoutError = "";
    loggingOut = true;
    try {
      await signOut();
    } catch (cause) {
      logoutError = `已在此裝置登出，但遠端清理未完成：${message(cause)}`;
    } finally {
      loggingOut = false;
      confirmLogout = false;
    }
  }
</script>

<svelte:head
  ><title>海大教室借用平台</title><meta
    name="description"
    content="國立臺灣海洋大學教室查詢、借用申請、課表與借用管理。"
  /></svelte:head
>
<a class="skip-link" href="#main">跳至主要內容</a>
<!-- Column shell: short pages keep the footer on the viewport floor. -->
<div class="shell">
  <AppHeader
    path={page.url.pathname}
    signedIn={!!$session}
    isAdmin={$profile?.role === "admin"}
    {unread}
    userName={$profile?.name || "Google 帳號"}
    userRole={roleLabel}
    onlogout={() => (confirmLogout = true)}
  />
  <ConfirmModal
    bind:open={confirmLogout}
    eyebrow="SIGN OUT・登出"
    title="確定要登出嗎？"
    confirmLabel={loggingOut ? "正在登出…" : "登出"}
    confirmVariant="board"
    busy={loggingOut}
    onconfirm={logout}
  >
    <p class="logout-note">
      登出後這台裝置會暫停推播；再次登入時會詢問是否重新開啟。
    </p>
  </ConfirmModal>
  <ConfirmModal
    bind:open={askPush}
    eyebrow="PUSH・推播通知"
    title="要在這台裝置開啟推播嗎？"
    confirmLabel={enablingPush ? "正在開啟…" : "開啟推播"}
    confirmVariant="board"
    cancelLabel="這次不用"
    busy={enablingPush}
    onconfirm={turnPushOn}
  >
    <p class="logout-note">
      這台裝置之前開過推播。開啟後，借用審核結果關掉網頁也收得到；之後可在帳號頁調整。
    </p>
  </ConfirmModal>
  {#if $config?.demo_data || $connectionError || logoutError}
    <div class="notices">
      {#if $config?.demo_data}<p class="notice demo">
          <span class="tag">DEMO</span
          >此環境使用示範教室資料；位置尚未經校方確認。
        </p>{/if}
      {#if $connectionError}<p class="notice error" role="alert">
          {$connectionError}<button type="button" onclick={reconnect}
            >重新連線</button
          >
        </p>{/if}
      {#if logoutError}<p class="notice error" role="alert">
          {logoutError}
        </p>{/if}
    </div>
  {/if}
  <main id="main" use:motion={{ kind: "page", key: page.url.pathname }}>
    {#key page.url.pathname === "/auth/callback" ? "callback" : `${$session?.user.id ?? "guest"}:${$profile?.role === "admin" ? "admin" : "borrower"}`}
      {@render children()}
    {/key}
  </main>
  <footer class="site-footer">
    <span class="footer-brand"
      >海大教室借用平台<span class="figure">NTOU ROOMS</span></span
    >
    <span>發展者：林品希、陳佳昀、林良承、李曜年、侯屏嘉、洪于宸</span>
  </footer>
</div>

<style>
  .logout-note {
    margin: 0;
    color: var(--text-soft);
  }
  .skip-link {
    position: fixed;
    top: -60px;
    left: 20px;
    padding: 10px 18px;
    background: var(--gold);
    color: var(--on-gold);
    font-weight: 700;
    z-index: calc(var(--z-header) + 1);
  }
  .skip-link:focus {
    top: 12px;
  }
  .notices {
    display: flex;
    flex-direction: column;
  }
  .notice {
    display: flex;
    align-items: center;
    gap: 12px;
    margin: 0;
    padding: 8px var(--page-pad-x);
    font-size: 14px;
    font-weight: 700;
  }
  .demo {
    background: var(--gold-pale);
    color: var(--gold-deep);
    border-bottom: 1px solid var(--gold-line);
  }
  .tag {
    font-family: var(--font-figure);
    letter-spacing: 0.2em;
    padding: 0 8px;
    background: var(--gold);
    color: var(--on-gold);
  }
  .error {
    background: var(--lamp-busy-halo);
    color: var(--lamp-busy-text);
    border-bottom: 1px solid var(--lamp-busy);
  }
  .error button {
    margin-left: auto;
    border: 1px solid currentColor;
    border-radius: var(--radius);
    background: var(--paper);
    color: inherit;
    padding: 4px 12px;
    font: inherit;
    cursor: pointer;
  }
  .shell {
    display: flex;
    flex-direction: column;
    min-height: 100vh;
    min-height: 100dvh;
  }
  main {
    flex: 1 0 auto;
    width: 100%;
    max-width: var(--page-max);
    margin: 0 auto;
    padding: var(--page-pad-top) var(--page-pad-x) 72px;
  }
  /* Always on screen, pinned to the viewport floor. */
  .site-footer {
    position: sticky;
    bottom: 0;
    z-index: var(--z-header);
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    justify-content: space-between;
    gap: 4px 24px;
    min-height: var(--footer-height);
    padding: 8px var(--page-pad-x);
    border-top: 4px solid var(--gold);
    background: var(--board);
    color: var(--board-muted);
    font-size: 13px;
  }
  .footer-brand {
    display: inline-flex;
    align-items: baseline;
    gap: 10px;
    color: var(--paper);
    font-weight: 700;
  }
  .footer-brand .figure {
    font-size: 13px;
    letter-spacing: 0.2em;
    color: var(--gold);
  }
</style>
