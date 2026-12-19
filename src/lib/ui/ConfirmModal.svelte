<script lang="ts">
  import type { Snippet } from "svelte";
  import { on } from "svelte/events";
  import Button from "./Button.svelte";
  import Eyebrow from "./Eyebrow.svelte";
  // Native <dialog> confirmation: summary of the target, optional extra fields
  // (e.g. a rejection reason) and a single confirm action.
  let {
    open = $bindable(false),
    eyebrow,
    title,
    summary,
    children,
    confirmLabel,
    form,
    confirmVariant = "primary",
    confirmDisabled = false,
    busy = false,
    cancelLabel = "取消",
    footerStatus,
    actions,
    wide = false,
    compact = false,
    batchReview = false,
    onconfirm,
    onclose,
  }: {
    open?: boolean;
    eyebrow?: string;
    title: string;
    summary?: Snippet;
    children?: Snippet;
    /** Leave out (with onconfirm) for a read-only sheet: only cancelLabel. */
    confirmLabel?: string;
    /** ID of a form submitted by the confirmation button. */
    form?: string;
    confirmVariant?: "primary" | "board" | "danger";
    confirmDisabled?: boolean;
    busy?: boolean;
    cancelLabel?: string;
    footerStatus?: string;
    /** Extra footer buttons, before the cancel button. */
    actions?: Snippet;
    /** Room for a detail sheet rather than a question. */
    wide?: boolean;
    /** Tighter field spacing with a height based on the content. */
    compact?: boolean;
    batchReview?: boolean;
    onconfirm?: () => void;
    onclose?: () => void;
  } = $props();

  let dialog: HTMLDialogElement | undefined = $state();
  const titleId = `modal-${Math.random().toString(36).slice(2, 9)}`;

  $effect(() => {
    if (!dialog) return;
    if (open && !dialog.open) dialog.showModal();
    else if (!open && dialog.open) dialog.close();
  });

  // Whether some scroll box from `target` up to `layer` can still move this way.
  function scrollsWithin(target: Element, layer: Element, event: WheelEvent) {
    for (let node: Element | null = target; node; node = node.parentElement) {
      const style = getComputedStyle(node);
      const canY =
        /auto|scroll/.test(style.overflowY) &&
        (event.deltaY > 0
          ? node.scrollTop + node.clientHeight < node.scrollHeight - 1
          : event.deltaY < 0 && node.scrollTop > 0);
      const canX =
        /auto|scroll/.test(style.overflowX) &&
        (event.deltaX > 0
          ? node.scrollLeft + node.clientWidth < node.scrollWidth - 1
          : event.deltaX < 0 && node.scrollLeft > 0);
      if (canY || canX) return true;
      if (node === layer) break;
    }
    return false;
  }

  $effect(() => {
    if (!open) return;
    // A wheel over the native backdrop can target the document directly.
    return on(
      window,
      "wheel",
      (event) => {
        if (event.ctrlKey) return;
        const target = event.target instanceof Element ? event.target : null;
        // Menus and calendars float in the top layer: past their own scroll
        // they would chain to the page behind the dialog, not to its content.
        const layer = target?.closest("[popover]");
        if (target && layer) {
          if (!scrollsWithin(target, layer, event)) event.preventDefault();
        } else if (!target?.closest("dialog:modal .content"))
          event.preventDefault();
      },
      { capture: true, passive: false },
    );
  });

  function handleClose() {
    open = false;
    onclose?.();
  }
  function cancel() {
    if (!busy) dialog?.close();
  }
  function backdrop(event: MouseEvent) {
    if (event.target === dialog) cancel();
  }
  function escape(event: Event) {
    if (busy) event.preventDefault();
  }
</script>

<!-- svelte-ignore a11y_click_events_have_key_events, a11y_no_noninteractive_element_interactions -->
<dialog
  class:wide
  class:compact
  class:batch-review={batchReview}
  bind:this={dialog}
  aria-labelledby={titleId}
  onclose={handleClose}
  oncancel={escape}
  onclick={backdrop}
>
  <div class="sheet">
    <header>
      <div>
        {#if eyebrow}<Eyebrow tag="p" text={eyebrow} class="on-board" />{/if}
        <h2 id={titleId}>{title}</h2>
      </div>
      <button
        type="button"
        class="close"
        aria-label="關閉"
        disabled={busy}
        onclick={cancel}>×</button
      >
    </header>
    <div class="content">
      {#if summary}<div class="summary">{@render summary()}</div>{/if}
      {@render children?.()}
    </div>
    <footer class:with-status={!!footerStatus}>
      {#if footerStatus}<p class="footer-status" role="status">
          {footerStatus}
        </p>{/if}
      {@render actions?.()}
      <Button variant="ghost" disabled={busy} onclick={cancel}
        >{cancelLabel}</Button
      >
      {#if confirmLabel && (onconfirm || form)}<Button
          variant={confirmVariant}
          type={form ? "submit" : "button"}
          {form}
          disabled={confirmDisabled || busy}
          onclick={onconfirm}>{busy ? "處理中…" : confirmLabel}</Button
        >{/if}
    </footer>
  </div>
</dialog>

<style>
  dialog {
    /* Tailwind preflight zeroes margins; native modal centring needs auto. */
    margin: auto;
    width: min(560px, calc(100vw - 32px));
    max-height: calc(100vh - 64px);
    padding: 0;
    border: var(--border) solid var(--board);
    border-radius: var(--radius);
    background: var(--paper);
    color: var(--text);
    box-shadow: var(--shadow-modal);
    overflow: hidden;
    overscroll-behavior: contain;
  }
  /* Title and buttons stay in view; only the content between scrolls. */
  .sheet {
    display: flex;
    flex-direction: column;
    max-height: calc(100vh - 64px - 2 * var(--border));
    max-height: calc(100dvh - 64px - 2 * var(--border));
  }
  header,
  footer {
    flex: none;
  }
  dialog.wide {
    width: min(720px, calc(100vw - 32px));
  }
  .compact .content {
    --control-height: 2.5rem;
    gap: 0.5rem;
    padding-block: 0.625rem;
  }
  .compact footer {
    padding-block: 0.5rem;
  }
  @media (max-width: 640px) {
    dialog.compact {
      max-height: calc(100dvh - 16px);
    }
    .compact .sheet {
      max-height: calc(100dvh - 16px - 2 * var(--border));
    }
    .compact .content {
      gap: 0.375rem;
      padding-block: 0.4375rem;
    }
  }
  dialog.batch-review {
    --batch-height: min(calc(100dvh - 32px), 680px);
    width: min(860px, calc(100vw - 32px));
    max-height: var(--batch-height);
  }
  .batch-review .sheet {
    max-height: calc(var(--batch-height) - 2 * var(--border));
  }
  .batch-review .content {
    gap: 12px;
    padding-block: 12px;
  }
  dialog::backdrop {
    background: rgba(15, 24, 48, 0.55);
    touch-action: none;
  }
  dialog[open] {
    animation: drop var(--duration-slow) var(--ease-out);
  }
  header {
    display: flex;
    align-items: flex-start;
    justify-content: space-between;
    gap: 16px;
    padding: 18px 20px;
    background: var(--board);
    color: var(--paper);
    border-bottom: 4px solid var(--gold);
  }
  header :global(.on-board) {
    margin: 0 0 4px;
    color: var(--gold);
  }
  h2 {
    margin: 0;
    font-size: 22px;
    font-weight: 900;
    line-height: 1.3;
    letter-spacing: 0;
  }
  .close {
    border: 0;
    background: transparent;
    color: var(--board-muted);
    font-size: 26px;
    line-height: 1;
    min-width: 36px;
    min-height: 36px;
    cursor: pointer;
  }
  .close:hover:not(:disabled) {
    color: var(--paper);
  }
  .close:focus-visible {
    outline: 3px solid var(--gold);
  }
  .content {
    display: flex;
    flex-direction: column;
    gap: 16px;
    min-height: 0;
    padding: 20px;
    overflow-y: auto;
    overscroll-behavior: contain;
  }
  .summary {
    padding: 14px 16px;
    background: var(--sand);
    border-left: 4px solid var(--board);
  }
  /* Scoped resets: legacy app.css styles every <footer> as the site footer. */
  footer {
    border-top: 0;
    font-size: inherit;
    color: inherit;
    display: flex;
    justify-content: flex-end;
    flex-wrap: wrap;
    gap: 12px;
    padding: 0 20px 20px;
  }
  footer.with-status {
    align-items: center;
    flex-wrap: nowrap;
  }
  .footer-status {
    flex: 1 1 0;
    min-width: 0;
    margin: 0;
    color: var(--text-muted);
    font-size: 14px;
  }
  footer.with-status > :global(button) {
    flex: none;
    white-space: nowrap;
  }
  /* Phone: more of the screen, and two buttons to a row. */
  @media (max-width: 720px) {
    dialog {
      max-height: calc(100dvh - 32px);
    }
    .sheet {
      max-height: calc(100dvh - 32px - 2 * var(--border));
    }
    header {
      padding: 14px 16px;
    }
    .content {
      padding: 16px;
    }
    footer {
      gap: 10px;
      padding: 12px 16px 16px;
      border-top: 1px solid var(--line);
    }
    footer:not(.with-status) > :global(*) {
      flex: 1 1 calc(50% - 5px);
    }
  }
  @keyframes drop {
    from {
      opacity: 0;
      transform: translateY(-12px);
    }
  }
</style>
