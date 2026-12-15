<script lang="ts">
  import { page } from "$app/state";
  import Button from "$lib/ui/Button.svelte";
  import EmptyState from "$lib/ui/EmptyState.svelte";
  import PageTitle from "$lib/ui/PageTitle.svelte";
  const missing = $derived(page.status === 404);
</script>

<PageTitle
  eyebrow={`ERROR ${page.status}・${missing ? "找不到頁面" : "載入失敗"}`}
  title={missing ? "找不到這個頁面" : "頁面暫時無法載入"}
/>
<div class="body">
  <EmptyState
    icon="location"
    tone={missing ? "plain" : "error"}
    title={missing ? "這個位置沒有指標" : "連線出了點問題"}
    body={missing
      ? "網址可能已變更，請回到教室查詢繼續操作。"
      : "請稍後重新整理，或回到教室查詢。"}
  >
    {#snippet actions()}<Button variant="primary" href="/">返回教室查詢</Button
      >{/snippet}
  </EmptyState>
</div>

<style>
  .body {
    margin-top: 32px;
  }
</style>
