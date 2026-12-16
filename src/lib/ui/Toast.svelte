<script lang="ts">
  // One message pinned to the bottom of the page; the caller owns its lifetime.
  import Light from "./Light.svelte";
  import type { LampTone } from "./lamps";
  let {
    message,
    tone = "ok",
    ondismiss,
  }: {
    message: string;
    tone?: LampTone;
    ondismiss?: () => void;
  } = $props();
</script>

<div class="toast {tone}" role={tone === "busy" ? "alert" : "status"}>
  <Light {tone} />
  <p>{message}</p>
  {#if ondismiss}
    <button type="button" aria-label="關閉訊息" onclick={ondismiss}>×</button>
  {/if}
</div>

<style>
  .toast {
    position: fixed;
    left: 50%;
    bottom: calc(var(--footer-height) + 20px);
    z-index: var(--z-modal);
    transform: translateX(-50%);
    display: flex;
    align-items: center;
    gap: 12px;
    min-width: 320px;
    max-width: min(560px, calc(100vw - 32px));
    padding: 14px 16px 14px 18px;
    background: var(--board);
    color: var(--paper);
    /* No offset shadow: it ran past the gold edge, which should be one
       unbroken stripe from top to bottom. */
    border-left: 6px solid var(--gold);
    animation: rise var(--duration-slow) var(--ease-out);
  }
  /* Errors: red edge; they stay until closed. */
  .toast.busy {
    border-left-color: var(--lamp-busy);
  }
  p {
    flex: 1;
    margin: 0;
    font-size: 15px;
    font-weight: 700;
  }
  button {
    border: 0;
    background: transparent;
    color: var(--board-muted);
    font-size: 22px;
    line-height: 1;
    min-width: 32px;
    min-height: 32px;
    cursor: pointer;
  }
  button:hover {
    color: var(--paper);
  }
  button:focus-visible {
    outline: 3px solid var(--gold);
  }
  @keyframes rise {
    from {
      opacity: 0;
      transform: translate(-50%, 12px);
    }
  }
</style>
