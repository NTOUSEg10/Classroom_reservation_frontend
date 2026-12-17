<script lang="ts">
  import type { Snippet } from "svelte";
  import Eyebrow from "./Eyebrow.svelte";
  let {
    eyebrow,
    title,
    actions,
  }: { eyebrow: string; title: string; actions?: Snippet } = $props();
</script>

<!-- Fixed height so every page title sits at the same position. -->
<section class="page-title">
  <div class="text">
    <Eyebrow text={eyebrow} />
    <h1 data-motion="title">{title}</h1>
  </div>
  {#if actions}<div class="actions">{@render actions()}</div>{/if}
</section>

<style>
  .page-title {
    min-height: var(--title-min-height);
    display: flex;
    flex-wrap: wrap;
    align-items: flex-end;
    justify-content: space-between;
    gap: 16px;
  }
  .text {
    display: flex;
    flex-direction: column;
    gap: 6px;
  }
  h1 {
    margin: 0;
    font-size: 40px;
    font-weight: 900;
    line-height: 1.15;
    letter-spacing: 0;
    color: var(--text);
  }
  .actions {
    display: flex;
    flex-wrap: wrap;
    gap: 12px;
    align-items: center;
  }
  @media (max-width: 720px) {
    .page-title {
      align-items: flex-start;
      flex-direction: column;
      gap: 12px;
      margin-bottom: 4px;
    }
    h1 {
      font-size: 30px;
    }
  }
</style>
