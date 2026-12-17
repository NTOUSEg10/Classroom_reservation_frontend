<script lang="ts">
  import type { Snippet } from "svelte";
  // A standing note under a field or form: what is allowed, before anything
  // goes wrong (problems float in FloatingTip instead). Navy "i", muted text.
  let { children }: { children: Snippet } = $props();
</script>

<span class="hint"
  ><svg class="mark" viewBox="0 0 16 16" aria-hidden="true"
    ><circle cx="8" cy="8" r="8" /><circle
      class="ink"
      cx="8"
      cy="4.6"
      r="1.25"
    /><rect class="ink" x="7" y="6.8" width="2" height="5.4" rx="1" /></svg
  ><span class="text">{@render children()}</span></span
>

<style>
  .hint {
    display: flex;
    align-items: flex-start;
    gap: 6px;
    margin: 0;
    font-size: 13px;
    line-height: 1.5;
    color: var(--text-muted);
  }
  /* Drawn, not typed: a letter sits off-centre in most fonts. */
  .mark {
    flex: none;
    width: 16px;
    height: 16px;
    margin-top: 1.5px;
    fill: var(--board);
  }
  .mark .ink {
    fill: var(--white, #fff);
  }
</style>
