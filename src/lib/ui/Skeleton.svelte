<script lang="ts">
  // Loading placeholder: plain text lines, or the shape of a DoorPlate.
  let {
    variant = "lines",
    lines = 3,
    label = "載入中",
  }: {
    variant?: "lines" | "plate";
    lines?: number;
    label?: string;
  } = $props();
</script>

<div class="skeleton {variant}" role="status" aria-label={label}>
  {#if variant === "plate"}
    <div class="head"><span class="bar code"></span></div>
    <div class="body">
      <span class="bar wide"></span>
      <span class="bar"></span>
      <span class="bar track"></span>
    </div>
  {:else}
    {#each { length: lines }, index (index)}
      <span class="bar" class:short={index === lines - 1}></span>
    {/each}
  {/if}
</div>

<style>
  .skeleton {
    display: flex;
    flex-direction: column;
    gap: 10px;
  }
  .bar {
    display: block;
    height: 14px;
    width: 100%;
    background: linear-gradient(
      90deg,
      var(--sand-deep) 0%,
      var(--sand) 50%,
      var(--sand-deep) 100%
    );
    background-size: 200% 100%;
    animation: shimmer 1.4s linear infinite;
  }
  .short {
    width: 60%;
  }
  .plate {
    flex-direction: row;
    flex-wrap: wrap;
    gap: 0;
    border: var(--border) solid var(--line-strong);
    background: var(--paper);
  }
  .head {
    flex: 0 0 176px;
    min-height: 120px;
    background: var(--board);
    padding: 16px 20px;
  }
  .head .bar {
    height: 30px;
    width: 80%;
    background: var(--board-line);
    animation: none;
  }
  .body {
    flex: 1 1 320px;
    display: flex;
    flex-direction: column;
    gap: 10px;
    padding: 16px 18px;
  }
  .wide {
    width: 75%;
  }
  .track {
    height: 22px;
  }
  @keyframes shimmer {
    from {
      background-position: 200% 0;
    }
    to {
      background-position: -200% 0;
    }
  }
  @media (prefers-reduced-motion: reduce) {
    .bar {
      animation: none;
    }
  }
</style>
