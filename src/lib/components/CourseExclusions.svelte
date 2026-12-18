<script lang="ts" module>
  const dateFormat = /^\d{4}-\d{2}-\d{2}$/;

  type ExcludedLine = {
    text: string;
    dates: string[];
    problem: string;
  };

  export function excludedDateLines(
    value: string,
    first: string,
    last: string,
  ): ExcludedLine[] {
    return value.split("\n").map((text) => {
      const dates = text.split(/[\s,，]+/).filter(Boolean);
      const invalid = dates.some((date) => {
        if (!dateFormat.test(date) || date.startsWith("0000-")) return true;
        const parsed = new Date(date + "T00:00:00Z");
        return (
          !Number.isFinite(parsed.getTime()) ||
          parsed.toISOString().slice(0, 10) !== date
        );
      });
      const outOfRange = dates.some(
        (date) => (first && date < first) || (last && date > last),
      );
      return {
        text,
        dates,
        problem: invalid
          ? "輸入日期不合法"
          : outOfRange
            ? "輸入日期超出範圍"
            : "",
      };
    });
  }
</script>

<script lang="ts">
  import { onDestroy } from "svelte";
  import Field from "#lib/ui/Field.svelte";
  import { hideTip, showTip } from "#lib/ui/tip.ts";

  let {
    value = $bindable(),
    lines,
    disabled,
  }: { value: string; lines: ExcludedLine[]; disabled: boolean } = $props();
  const id = $props.id();
  const errorsId = id + "-exclusion-errors";
  const errors = $derived(
    lines.flatMap((line, index) =>
      line.problem ? ["第 " + (index + 1) + " 行" + line.problem + "。"] : [],
    ),
  );
  let scrollTop = $state(0);
  let scrollLeft = $state(0);
  let mirror: HTMLDivElement | undefined = $state();
  let tipAnchor: HTMLElement | undefined;
  let tipText = "";

  function clearTip() {
    if (tipAnchor) hideTip(tipAnchor, "info");
    tipAnchor = undefined;
    tipText = "";
  }
  onDestroy(clearTip);

  function pointAtLine(event: PointerEvent) {
    if (event.type === "pointermove" && event.pointerType === "touch") return;
    const firstRow = mirror?.firstElementChild?.getBoundingClientRect();
    if (!firstRow?.height) return;
    const index = Math.floor((event.clientY - firstRow.top) / firstRow.height);
    const row = mirror?.children[index];
    const problem = lines[index]?.problem;
    if (row === tipAnchor && problem === tipText) return;
    clearTip();
    if (row instanceof HTMLElement && problem) {
      tipAnchor = row;
      tipText = problem;
      showTip(row, problem, "info");
    }
  }

  function followScroll(input: HTMLTextAreaElement) {
    scrollTop = input.scrollTop;
    scrollLeft = input.scrollLeft;
    clearTip();
  }

  function edit(event: Event & { currentTarget: HTMLTextAreaElement }) {
    const input = event.currentTarget;
    const cursor = input.selectionStart;
    const text = input.value;
    if (
      event instanceof InputEvent &&
      event.inputType.startsWith("insert") &&
      !event.isComposing
    ) {
      if (event.data === "-" && text.slice(cursor - 2, cursor) === "--") {
        input.setRangeText("", cursor - 1, cursor, "end");
      } else if (cursor === text.length || text[cursor] === "\n") {
        const start = text.lastIndexOf("\n", cursor - 1) + 1;
        const line = text.slice(start, cursor);
        if (/^\d{4}(?:-\d{2})?$/.test(line)) {
          input.setRangeText("-", cursor, cursor, "end");
        } else if (dateFormat.test(line)) {
          if (cursor === text.length) {
            input.setRangeText("\n", cursor, cursor, "end");
            input.scrollTop = input.scrollHeight;
          } else {
            input.setSelectionRange(cursor + 1, cursor + 1);
          }
        }
      }
    }
    value = input.value;
    followScroll(input);
  }
</script>

<Field
  label="停課日期（選填）"
  hint="輸入八位數字，會自動補上「-」並換行。"
  autoGrow={false}
>
  <div
    class="excluded-editor"
    role="group"
    aria-label="停課日期編輯器"
    onpointermove={pointAtLine}
    onpointerleave={(event) => {
      if (event.pointerType !== "touch") clearTip();
    }}
    onpointerup={(event) => {
      if (event.pointerType === "touch") pointAtLine(event);
    }}
  >
    <div class="mirror-window" aria-hidden="true">
      <div
        bind:this={mirror}
        style:transform={"translateY(" + -scrollTop + "px)"}
        style:--text-offset={-scrollLeft + "px"}
      >
        {#each lines as line, index (index)}
          <div
            class="excluded-line"
            class:invalid={!!line.problem}
            data-tip-icon={line.problem ? "warning" : undefined}
          >
            <span class="line-number">{index + 1}</span>
            <span class="line-text"><span>{line.text}</span></span>
          </div>
        {/each}
      </div>
    </div>
    <textarea
      class="excluded-dates"
      rows="5"
      wrap="off"
      {value}
      oninput={edit}
      onscroll={(event) => followScroll(event.currentTarget)}
      onblur={clearTip}
      aria-invalid={errors.length > 0 || undefined}
      aria-describedby={errors.length ? errorsId : undefined}
      {disabled}></textarea>
  </div>
</Field>

{#if errors.length}
  <span id={errorsId} class="sr-only">{errors.join(" ")}</span>
{/if}

<style>
  .excluded-editor {
    --gutter-width: 38px;
    --line-height: 24px;
    position: relative;
    height: calc(5 * var(--line-height) + 16px);
    border-bottom: 3px solid var(--board);
    background: var(--sand);
  }
  .excluded-editor:focus-within {
    border-bottom-color: var(--gold-line);
    background: var(--paper);
    box-shadow: 0 0 0 2px var(--gold-line);
  }
  .excluded-editor::before {
    position: absolute;
    inset: 0 auto 0 0;
    width: var(--gutter-width);
    border-right: 1px solid var(--line-strong);
    background: var(--sand-deep);
    content: "";
  }
  .mirror-window {
    position: absolute;
    inset: 0;
    overflow: hidden;
    padding-block: 8px;
    pointer-events: none;
  }
  .excluded-line {
    display: grid;
    grid-template-columns: var(--gutter-width) minmax(0, 1fr);
    height: var(--line-height);
    line-height: var(--line-height);
    white-space: pre;
  }
  .excluded-line.invalid {
    background: color-mix(in srgb, var(--danger) 8%, transparent);
    color: var(--danger);
  }
  .line-number {
    padding-inline-end: 8px;
    color: var(--text-muted);
    font-variant-numeric: tabular-nums;
    text-align: right;
  }
  .invalid .line-number {
    color: inherit;
  }
  .line-text {
    overflow: hidden;
    padding-inline: 10px;
  }
  .line-text > span {
    display: block;
    transform: translateX(var(--text-offset));
  }
  .excluded-editor .excluded-dates {
    position: absolute;
    inset: 0 0 0 var(--gutter-width);
    width: calc(100% - var(--gutter-width));
    height: 100%;
    min-height: 0;
    max-height: none;
    border: 0;
    background: transparent;
    color: transparent;
    caret-color: var(--text);
    line-height: var(--line-height);
    overflow: auto;
    white-space: pre;
  }
  .excluded-editor .excluded-dates:is(:focus, :disabled) {
    background: transparent;
    color: transparent;
  }
  .excluded-editor .excluded-dates:focus-visible {
    box-shadow: none;
  }
  .excluded-editor .excluded-dates::selection {
    background: color-mix(in srgb, var(--gold) 42%, transparent);
    color: transparent;
  }
</style>
