<script lang="ts">
  import Icon from "#lib/components/Icon.svelte";
  // Fresh rows are waiting; the caller places it (it moves nothing itself).
  let { count, onapply }: { count: number; onapply: () => void } = $props();
</script>

<button type="button" class="pill" onclick={onapply}>
  <Icon name="refresh" size={16} weight={2.6} />
  <b class="figure">{count}</b> 筆更新・點此載入
</button>

<style>
  .pill {
    display: inline-flex;
    align-items: center;
    gap: 6px;
    height: 34px;
    padding: 0 16px;
    border: 0;
    border-radius: 999px;
    background: var(--gold);
    color: var(--board);
    font: inherit;
    font-size: 13px;
    font-weight: 700;
    white-space: nowrap;
    /* Navy base, pressed in on click, no hover change: as the primary
       buttons. */
    box-shadow: var(--shadow-press);
    cursor: pointer;
    animation: rise var(--duration-base) var(--ease-out);
    transition:
      translate var(--duration-fast) var(--ease-out),
      box-shadow var(--duration-fast) var(--ease-out);
  }
  .pill:active {
    translate: 0 2px;
    box-shadow: none;
  }
  .pill:focus-visible {
    outline: 3px solid var(--gold-line);
    outline-offset: 3px;
  }
  b {
    font-size: 15px;
  }
  @keyframes rise {
    from {
      opacity: 0;
      translate: 0 6px;
    }
  }
  @media (prefers-reduced-motion: reduce) {
    .pill {
      animation: none;
    }
  }
</style>
