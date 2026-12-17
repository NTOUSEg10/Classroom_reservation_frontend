<script lang="ts">
  import type { Snippet } from "svelte";
  import Icon from "#lib/components/Icon.svelte";
  // Calm placeholder for empty lists, sign-in prompts and error pages.
  type IconName =
    | "building"
    | "search"
    | "calendar"
    | "bell"
    | "user"
    | "location"
    | "shield"
    | "list"
    | "key"
    | "clock"
    | "check";
  let {
    icon = "location",
    title,
    body,
    tone = "plain",
    actions,
  }: {
    icon?: IconName;
    title: string;
    body?: string;
    tone?: "plain" | "error";
    actions?: Snippet;
  } = $props();
</script>

<section class="empty {tone}" role={tone === "error" ? "alert" : undefined}>
  <span class="icon" aria-hidden="true"><Icon name={icon} size={26} /></span>
  <div class="text">
    <h2>{title}</h2>
    {#if body}<p>{body}</p>{/if}
    {#if actions}<div class="actions">{@render actions()}</div>{/if}
  </div>
</section>

<style>
  .empty {
    display: flex;
    gap: 20px;
    align-items: flex-start;
    padding: 28px 32px;
    background: var(--paper);
    border: var(--border) solid var(--board);
    border-left-width: 8px;
  }
  .error {
    border-color: var(--lamp-busy);
  }
  .icon {
    flex: none;
    width: 52px;
    height: 52px;
    display: grid;
    place-items: center;
    background: var(--board);
    color: var(--gold);
  }
  .error .icon {
    background: var(--lamp-busy-halo);
    color: var(--lamp-busy-text);
  }
  h2 {
    margin: 0;
    font-size: 22px;
    font-weight: 900;
    line-height: 1.3;
    letter-spacing: 0;
  }
  p {
    margin: 6px 0 0;
    color: var(--text-soft);
    max-width: 60ch;
  }
  .actions {
    display: flex;
    flex-wrap: wrap;
    gap: 12px;
    margin-top: 18px;
  }
</style>
