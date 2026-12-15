<script lang="ts">
  import { scriptRuns } from "./text";
  // Latin runs use Barlow with wide tracking; CJK runs switch to Noto Sans TC.
  let {
    text,
    tag = "span",
    class: className = "",
  }: { text: string; tag?: "span" | "p"; class?: string } = $props();
  const runs = $derived(scriptRuns(text));
</script>

<svelte:element this={tag} class="eyebrow {className}"
  >{#each runs as run, index (index)}{#if run.cjk}<span class="zh"
        >{run.text}</span
      >{:else}{run.text}{/if}{/each}</svelte:element
>
