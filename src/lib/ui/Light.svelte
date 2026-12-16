<script lang="ts">
  import type { LampTone } from "./lamps";
  import { motion } from "$lib/motion";
  let {
    tone,
    label,
    pulse = false,
    size = "md",
    detail,
  }: {
    tone: LampTone;
    label?: string;
    pulse?: boolean;
    size?: "sm" | "md";
    /** Second, smaller line under the label. */
    detail?: string;
  } = $props();
</script>

<span
  class="light {tone} {size}"
  class:two={!!detail}
  use:motion={{ kind: "status", key: tone }}
  ><span class="lamp" class:pulse aria-hidden="true"></span>{#if detail}<span
      class="text"><span>{label ?? ""}</span><small>{detail}</small></span
    >{:else}{label ?? ""}{/if}</span
>

<style>
  .light {
    display: inline-flex;
    align-items: center;
    gap: 8px;
    font-weight: 700;
    line-height: 1.3;
  }
  .md {
    font-size: 15px;
  }
  /* Two lines: the lamp stays with the first; nothing wraps. */
  .two {
    align-items: flex-start;
  }
  .two .lamp {
    margin-top: 0.3em;
  }
  .text {
    display: flex;
    flex-direction: column;
    white-space: nowrap;
  }
  .text small {
    font-size: 12px;
    font-weight: 500;
    opacity: 0.85;
  }
  .sm {
    font-size: 14px;
  }
  .lamp {
    flex-shrink: 0;
    width: 12px;
    height: 12px;
    border-radius: 50%;
  }
  .ok {
    color: var(--lamp-ok-text);
  }
  .ok .lamp {
    background: var(--lamp-ok);
    box-shadow: 0 0 0 3px var(--lamp-ok-halo);
  }
  .busy {
    color: var(--lamp-busy-text);
  }
  .busy .lamp {
    background: var(--lamp-busy);
    box-shadow: 0 0 0 3px var(--lamp-busy-halo);
  }
  .wait {
    color: var(--lamp-wait-text);
  }
  .wait .lamp {
    background: var(--lamp-wait);
    box-shadow: 0 0 0 3px var(--lamp-wait-halo);
  }
  .use {
    color: var(--lamp-use-text);
  }
  .use .lamp {
    background: var(--lamp-use);
    box-shadow: 0 0 0 3px var(--lamp-use-halo);
  }
  .off {
    color: var(--lamp-off-text);
  }
  .off .lamp {
    background: var(--lamp-off);
    box-shadow: 0 0 0 3px var(--lamp-off-halo);
  }
  .pulse {
    animation: pulse 1.6s ease-in-out infinite;
  }
  @keyframes pulse {
    50% {
      opacity: 0.35;
    }
  }
  @media (prefers-reduced-motion: reduce) {
    .pulse {
      animation: none;
    }
  }
</style>
