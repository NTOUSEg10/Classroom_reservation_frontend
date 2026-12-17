<script lang="ts">
  import { onDestroy } from "svelte";
  import { afterNavigate, goto, replaceState } from "$app/navigation";
  import { page } from "$app/state";
  import { completeGoogleSignIn, message } from "#lib/api.ts";
  import Button from "#lib/ui/Button.svelte";
  import EmptyState from "#lib/ui/EmptyState.svelte";
  import PageTitle from "#lib/ui/PageTitle.svelte";
  import LoadingShape from "#lib/ui/LoadingShape.svelte";
  let error = $state("");
  let handled = false;
  let active = true;
  onDestroy(() => {
    active = false;
  });
  afterNavigate(async ({ complete }) => {
    if (handled) return;
    handled = true;
    const callback = new URL(window.location.href);
    await complete;
    if (!active) return;
    replaceState("/auth/callback", page.state);
    void completeGoogleSignIn(callback)
      .then(() => {
        if (active) return goto("/account", { replaceState: true });
      })
      .catch((cause) => {
        if (active) error = message(cause);
      });
  });
</script>

<svelte:head><title>確認 Google 登入 | 海大教室借用平台</title></svelte:head>
<PageTitle eyebrow="SIGN IN・登入" title="確認學校 Google 登入" />

<div class="body">
  {#if error}
    <EmptyState icon="user" tone="error" title="登入沒有完成" body={error}>
      {#snippet actions()}<Button variant="primary" href="/login"
          >重新登入</Button
        ><Button variant="secondary" href="/">先查詢教室</Button>{/snippet}
    </EmptyState>
  {:else}
    <p class="wait" role="status">正在確認登入資訊，完成後會帶你前往帳號頁…</p>
    <LoadingShape kind="lines" count={3} label="正在確認登入資訊" />
  {/if}
</div>

<style>
  .body {
    display: flex;
    flex-direction: column;
    gap: 16px;
    margin-top: 24px;
  }
  .wait {
    margin: 0;
    font-weight: 700;
    color: var(--text-soft);
  }
</style>
