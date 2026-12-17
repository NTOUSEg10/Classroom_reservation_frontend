<script lang="ts">
  import { onMount } from "svelte";
  import {
    disablePush,
    enablePush,
    message,
    pushStatus,
    type PushStatus,
  } from "#lib/api.ts";
  // 此裝置推播: on with permission and a subscription; blocked and
  // unsupported browsers say why the switch cannot move.
  let {
    ondone,
    onerror,
  }: {
    ondone?: (text: string) => void;
    onerror?: (text: string) => void;
  } = $props();

  let status = $state<PushStatus | null>(null);
  let busy = $state(false);
  const hints: Record<PushStatus, string> = {
    on: "審核結果會推播到這台裝置",
    off: "關閉中",
    blocked: "已被瀏覽器封鎖，請在網站設定允許通知",
    unsupported: "此瀏覽器不支援推播",
  };
  onMount(() => {
    void pushStatus().then((value) => (status = value));
  });
  async function toggle() {
    busy = true;
    const turningOn = status !== "on";
    try {
      if (turningOn) await enablePush();
      else await disablePush();
      ondone?.(
        turningOn
          ? "背景推播已啟用，你可以在此裝置接收借用狀態通知。"
          : "已關閉此裝置的推播。",
      );
    } catch (cause) {
      onerror?.(message(cause));
    } finally {
      status = await pushStatus().catch(() => status);
      busy = false;
    }
  }
</script>

<div class="device">
  <button
    type="button"
    role="switch"
    class="switch"
    aria-checked={status === "on"}
    aria-describedby="push-hint"
    disabled={!status ||
      busy ||
      status === "blocked" ||
      status === "unsupported"}
    onclick={toggle}
    ><span class="knob" aria-hidden="true"></span>此裝置推播</button
  >
  <span id="push-hint" class="hint"
    >{busy ? "處理中…" : status ? hints[status] : "確認中…"}</span
  >
</div>

<style>
  .device {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 4px 12px;
  }
  .switch {
    display: flex;
    align-items: center;
    gap: 10px;
    min-height: var(--control-height);
    padding: 0;
    border: 0;
    background: none;
    color: var(--text);
    font: inherit;
    font-size: 15px;
    font-weight: 700;
    cursor: pointer;
  }
  .knob {
    position: relative;
    width: 44px;
    height: 24px;
    border: var(--border) solid var(--board);
    border-radius: 12px;
    background: var(--sand-deep);
    transition: background var(--duration-fast) var(--ease-out);
  }
  .knob::after {
    content: "";
    position: absolute;
    top: 2px;
    left: 2px;
    width: 16px;
    height: 16px;
    border-radius: 50%;
    background: var(--board);
    transition: transform var(--duration-fast) var(--ease-out);
  }
  .switch[aria-checked="true"] .knob {
    background: var(--gold);
  }
  .switch[aria-checked="true"] .knob::after {
    transform: translateX(20px);
  }
  .switch:disabled {
    color: var(--text-muted);
    cursor: not-allowed;
  }
  .switch:disabled .knob {
    border-style: dashed;
    border-color: var(--line-strong);
  }
  .switch:focus-visible {
    outline: 3px solid var(--gold-line);
    outline-offset: 2px;
  }
  .hint {
    font-size: 13px;
    color: var(--text-muted);
  }
</style>
