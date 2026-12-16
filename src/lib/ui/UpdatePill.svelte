<script lang="ts">
  // Fresh rows are waiting. Floats over the top of the list (takes no room,
  // so nothing moves) until the user asks for them.
  // lift: px from the slot up to where the pill starts (phoneLift on phones,
  // where headings wrap and leave less room above the rule).
  let {
    count,
    onapply,
    lift = 20,
    phoneLift = lift,
  }: {
    count: number;
    onapply: () => void;
    lift?: number;
    phoneLift?: number;
  } = $props();
</script>

<div class="slot" style:--desk-lift="{lift}px" style:--phone-lift="{phoneLift}px">
  <button type="button" class="pill" onclick={onapply}>
    有 <b class="figure">{count}</b> 筆更新・點此載入
  </button>
</div>

<style>
  .slot {
    --lift: var(--desk-lift);
    position: sticky;
    /* Scrolled: rides just under the page header. */
    top: calc(var(--header-height) + 12px + var(--lift));
    z-index: 3;
    height: 0;
    display: flex;
    justify-content: center;
    overflow: visible;
  }
  .pill {
    display: inline-flex;
    align-items: center;
    gap: 4px;
    min-height: 40px;
    /* Straddles the rule above the list instead of covering a row. */
    margin-top: calc(var(--lift) * -1);
    padding: 0 18px 0 14px;
    border: 0;
    border-left: 6px solid var(--gold);
    border-radius: 0;
    background: var(--board);
    color: var(--paper);
    font: inherit;
    font-size: 14px;
    font-weight: 700;
    cursor: pointer;
    animation: drop var(--duration-base) var(--ease-out);
    transition: background var(--duration-fast);
  }
  .pill:hover {
    background: color-mix(in srgb, var(--board) 88%, white);
  }
  .pill:focus-visible {
    outline: 3px solid var(--gold);
    outline-offset: 2px;
  }
  b {
    color: var(--gold);
    font-size: 17px;
  }
  @keyframes drop {
    from {
      opacity: 0;
      transform: translateY(-8px);
    }
  }
  @media (max-width: 720px) {
    .slot {
      --lift: var(--phone-lift);
    }
  }
  @media (prefers-reduced-motion: reduce) {
    .pill {
      animation: none;
    }
  }
</style>
