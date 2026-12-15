<script lang="ts">
  import Button from "./Button.svelte";
  // "1–20 / 57 筆  ‹ 上一頁  下一頁 ›" for offset/limit lists.
  let {
    offset,
    limit,
    total,
    unit = "筆",
    label,
    disabled = false,
    onpage,
  }: {
    offset: number;
    limit: number;
    total: number;
    unit?: string;
    label: string;
    disabled?: boolean;
    onpage: (delta: -1 | 1) => void;
  } = $props();
</script>

<nav class="pager" aria-label={label}>
  <span
    ><span class="figure"
      >{total ? offset + 1 : 0}–{Math.min(offset + limit, total)}</span
    >
    / <span class="figure">{total}</span>
    {unit}</span
  >
  <Button
    variant="secondary"
    size="sm"
    disabled={disabled || offset === 0}
    onclick={() => onpage(-1)}>‹ 上一頁</Button
  >
  <Button
    variant="secondary"
    size="sm"
    disabled={disabled || offset + limit >= total}
    onclick={() => onpage(1)}>下一頁 ›</Button
  >
</nav>

<style>
  .pager {
    display: flex;
    align-items: center;
    justify-content: flex-end;
    gap: 10px;
    font-weight: 700;
  }
  .figure {
    font-size: 18px;
  }
</style>
