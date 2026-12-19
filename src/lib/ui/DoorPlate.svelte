<script lang="ts">
  import { floorLabel } from "#lib/floor.ts";
  import type { Snippet } from "svelte";
  import Light from "./Light.svelte";
  import type { Lamp } from "./lamps";
  let {
    code,
    building,
    floor,
    name,
    capacity,
    equipment = [],
    lamp,
    inactive = false,
    timeline,
    actions,
  }: {
    code: string;
    building: string;
    floor: string | number;
    name: string;
    capacity: number | null;
    equipment?: string[];
    lamp: Lamp;
    inactive?: boolean;
    timeline?: Snippet;
    actions?: Snippet;
  } = $props();
</script>

<article class="plate" class:inactive data-motion="item">
  <div class="code-plate">
    <span class="tag">ROOM</span>
    <span class="code figure">{code}</span>
    <span class="where">{building} ・ {floorLabel(floor)}</span>
  </div>
  <div class="body">
    <div class="row head">
      <h3>{name}</h3>
      <Light tone={lamp.tone} label={lamp.label} pulse={lamp.pulse} size="sm" />
    </div>
    <div class="row meta">
      {#if capacity == null}
        <span class="cap-label unknown">容量未提供</span>
      {:else}
        <span class="cap-label"
          >容納 <span class="figure-unit"
            ><b class="figure cap">{capacity}</b><span>人</span></span
          ></span
        >
      {/if}
      {#each equipment as item (item)}<span class="equip">{item}</span>{/each}
    </div>
    {#if timeline}{@render timeline()}{/if}
    {#if actions}<div class="actions">{@render actions()}</div>{/if}
  </div>
</article>

<style>
  .plate {
    display: flex;
    flex-wrap: wrap;
    background: var(--paper);
    border: var(--border) solid var(--board);
    transition:
      transform var(--duration-base) var(--ease-out),
      box-shadow var(--duration-base) var(--ease-out);
  }
  .plate:hover {
    transform: translateY(-2px);
    box-shadow: var(--shadow-raise);
  }
  .inactive {
    opacity: 0.65;
  }
  .code-plate {
    flex: 0 0 176px;
    background: var(--board);
    color: var(--paper);
    padding: 16px 20px;
    display: flex;
    flex-direction: column;
    justify-content: space-between;
    gap: 10px;
  }
  .tag {
    font-family: var(--font-figure);
    font-size: 12px;
    letter-spacing: 0.24em;
    color: var(--board-muted);
  }
  .code {
    font-size: 38px;
    white-space: nowrap;
  }
  .where {
    font-size: 13px;
    color: var(--board-muted);
  }
  .body {
    flex: 1 1 320px;
    min-width: 0;
    padding: 16px 22px;
    display: flex;
    flex-direction: column;
    gap: 12px;
  }
  .row {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 8px 12px;
  }
  .head {
    justify-content: space-between;
  }
  h3 {
    margin: 0;
    font-size: 18px;
    font-weight: 700;
  }
  .meta {
    font-size: 14px;
    color: var(--text-muted);
  }
  .figure-unit {
    font-size: 26px;
  }
  .cap-label {
    display: inline-flex;
    align-items: baseline;
    gap: 6px;
  }
  .cap {
    color: var(--text);
  }
  .cap-label.unknown {
    padding: 1px 8px;
    border: 1px dashed var(--line-strong);
    font-size: 13px;
    color: var(--text-muted);
  }
  .equip {
    border: 1px solid var(--line-strong);
    padding: 1px 8px;
    font-size: 13px;
    color: var(--text-soft);
  }
  .actions {
    display: flex;
    flex-wrap: wrap;
    justify-content: flex-end;
    gap: 10px;
  }
  /* Phone: the navy plate becomes a band across the top — code left,
     building right — so the body keeps the full width. */
  @media (max-width: 720px) {
    .code-plate {
      flex: 1 1 100%;
      flex-direction: row;
      align-items: baseline;
      justify-content: space-between;
      padding: 10px 16px;
    }
    .tag {
      display: none;
    }
    .code {
      font-size: 30px;
    }
    .body {
      flex-basis: 100%;
      padding: 14px 16px;
    }
  }
  @media (prefers-reduced-motion: reduce) {
    .plate:hover {
      transform: none;
    }
  }
</style>
