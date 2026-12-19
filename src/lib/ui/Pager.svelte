<script lang="ts">
  import Button from "./Button.svelte";
  import Select from "./Select.svelte";
  // "1–20 / 57 筆  ‹ 上一頁  下一頁 ›" for offset/limit lists.
  let {
    offset,
    limit,
    total,
    unit = "筆",
    label,
    disabled = false,
    sizes,
    pages = false,
    onpage,
    onsize,
  }: {
    offset: number;
    limit: number;
    total: number;
    unit?: string;
    label: string;
    disabled?: boolean;
    /** Page sizes to offer; omit for a fixed size. */
    sizes?: number[];
    /** Show "第 2 / 5 頁" in place of the row range. */
    pages?: boolean;
    onpage: (delta: -1 | 1) => void;
    onsize?: (size: number) => void;
  } = $props();
  const sizeOptions = $derived(
    (sizes ?? []).map((size) => ({ value: String(size), label: String(size) })),
  );
</script>

<nav class="pager" aria-label={label}>
  {#if sizes?.length}
    <span class="size"
      >每頁<Select
        label="每頁筆數"
        options={sizeOptions}
        value={String(limit)}
        {disabled}
        onchange={(value) => onsize?.(Number(value))}
      />{unit}</span
    >
  {/if}
  {#if pages}
    <span class="count"
      >第 <span class="figure"
        >{total ? Math.floor(offset / limit) + 1 : 0}</span
      >
      / <span class="figure">{Math.ceil(total / limit)}</span> 頁</span
    >
  {:else}
    <span class="count"
      ><span class="figure"
        >{total ? offset + 1 : 0}–{Math.min(offset + limit, total)}</span
      >
      / <span class="figure">{total}</span>
      {unit}</span
    >
  {/if}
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
  .size {
    display: inline-flex;
    align-items: center;
    gap: 8px;
    margin-right: auto;
  }
  .size :global(.select) {
    width: 84px;
  }
  /* Phone: page size on its own line, the page buttons below it. */
  @media (max-width: 720px) {
    .pager {
      flex-wrap: wrap;
      justify-content: space-between;
      row-gap: 12px;
    }
    .size {
      flex-basis: 100%;
    }
    .count {
      margin-right: auto;
    }
  }
  .count,
  .size,
  .pager :global(button) {
    white-space: nowrap;
  }
  .size :global(.field-label) {
    position: absolute;
    width: 1px;
    height: 1px;
    overflow: hidden;
    clip: rect(0 0 0 0);
  }
</style>
