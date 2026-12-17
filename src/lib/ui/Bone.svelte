<script lang="ts">
  // One grey placeholder block; LoadingShape composes these into page shapes.
  let {
    w = "100%",
    h = 14,
    dark = false,
    round = false,
  }: {
    /** CSS width, e.g. "60%" or 120 (px). */
    w?: string | number;
    h?: number;
    /** On navy surfaces (door plates, date blocks, table headers). */
    dark?: boolean;
    round?: boolean;
  } = $props();
  const width = $derived(typeof w === "number" ? `${w}px` : w);
</script>

<span
  class="bone"
  class:dark
  class:round
  style:width
  style:height="{h}px"
  aria-hidden="true"
></span>

<style>
  .bone {
    display: block;
    flex: none;
    max-width: 100%;
    background: linear-gradient(
      90deg,
      var(--bone-base, var(--sand-deep)) 0%,
      var(--bone-shine, var(--sand)) 50%,
      var(--bone-base, var(--sand-deep)) 100%
    );
    background-size: 200% 100%;
    animation:
      shimmer 1.4s linear infinite,
      late 0s 200ms both;
  }
  .dark {
    background: var(--board-line);
    animation: late 0s 200ms both;
    opacity: 0.7;
  }
  .round {
    border-radius: 50%;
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
    .bone,
    .dark {
      animation: none;
    }
  }
</style>
