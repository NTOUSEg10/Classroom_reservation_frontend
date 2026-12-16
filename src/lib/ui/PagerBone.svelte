<script lang="ts">
  import Bone from "./Bone.svelte";
  // The pager row above a list while it loads: same row, same wrap on
  // phones, bones where the numbers and buttons will be.
  let { sizes = true }: { sizes?: boolean } = $props();
</script>

<div class="pager" class:sizes aria-hidden="true">
  {#if sizes}<span class="size"
      >每頁<Bone w={84} h={44} /><Bone w={16} h={16} /></span
    >{/if}
  <span class="count"><Bone w={86} h={20} /></span>
  <Bone w={84} h={36} />
  <Bone w={84} h={36} />
</div>

<style>
  /* Pager.svelte's layout, kept in step with it. */
  .pager {
    display: flex;
    align-items: center;
    justify-content: flex-end;
    animation: late 0s 200ms both;
    gap: 10px;
    font-weight: 700;
  }
  /* With the size select the row is a control high; without, a button. */
  .pager.sizes {
    min-height: var(--control-height);
  }
  .size {
    display: inline-flex;
    align-items: center;
    gap: 8px;
    margin-right: auto;
  }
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
</style>
