<script lang="ts">
  // Violation points out of the 3 that suspend an account, as three cells:
  // orange while it is a warning (1–2), red once it suspends (3).
  let {
    points,
    size = "md",
    label = "違規點數",
  }: { points: number; size?: "sm" | "md"; label?: string } = $props();
  const LIMIT = 3;
  const tone = $derived(points >= LIMIT ? "busy" : "wait");
</script>

<span
  class="meter {size} {tone}"
  role="meter"
  aria-label={label}
  aria-valuemin="0"
  aria-valuemax={LIMIT}
  aria-valuenow={Math.min(points, LIMIT)}
  aria-valuetext="{points} / {LIMIT} 點"
>
  {#each [0, 1, 2] as index (index)}
    <span class:filled={index < points}></span>
  {/each}
</span>

<style>
  .meter {
    display: grid;
    grid-template-columns: repeat(3, 1fr);
    gap: 4px;
  }
  .meter.sm {
    display: inline-grid;
    width: 54px;
    gap: 3px;
  }
  .meter > span {
    height: 10px;
    background: var(--sand-deep);
  }
  .meter.sm > span {
    height: 8px;
  }
  .wait > .filled {
    background: var(--lamp-wait);
  }
  .busy > .filled {
    background: var(--lamp-busy);
  }
</style>
