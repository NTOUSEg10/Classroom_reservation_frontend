<script lang="ts">
  import { onMount } from "svelte";
  import type { Room } from "#lib/types.ts";
  import { watchMap, type MapState } from "#lib/map-loader.ts";
  import Icon from "./Icon.svelte";
  import { motion } from "#lib/motion.ts";
  import CampusMap from "#lib/map/CampusMap.svelte";
  let { room }: { room: Room } = $props();
  let mapState = $state<MapState>("loading");
  let watcher: ReturnType<typeof watchMap> | undefined;
  let mapImage = $state<HTMLImageElement>();
  // A map uploaded by the admins wins; otherwise the campus map / floor plan.
  const source = $derived(room.map_url);
  const hasCoordinates = $derived(
    Number.isFinite(room.map_x) && Number.isFinite(room.map_y),
  );
  onMount(() => {
    if (!source) return;
    watcher = watchMap((next) => (mapState = next));
    if (mapImage?.complete && mapImage.naturalWidth) watcher.loaded();
    if (!hasCoordinates) watcher.failed();
    return () => watcher?.dispose();
  });
</script>

<div class="room-map">
  {#if !source}
    <div class="campus">
      <CampusMap rooms={[room]} marked={room.code} />
    </div>
  {:else if mapState !== "fallback"}
    <div class="map-frame" aria-busy={mapState === "loading"}>
      <img
        bind:this={mapImage}
        src={source}
        alt="校園幾何位置示意圖，教室位置詳見下方文字"
        width="700"
        height="440"
        onload={() => watcher?.loaded()}
        onerror={() => watcher?.failed()}
      />
      {#if mapState === "ready" && hasCoordinates}<div
          class="map-pin"
          use:motion={{ kind: "location" }}
          style:left="{Math.max(0, Math.min(100, room.map_x!))}%"
          style:top="{Math.max(0, Math.min(100, room.map_y!))}%"
        >
          <Icon name="location" size={26} /><span>{room.code}</span>
        </div>{/if}
      {#if mapState === "loading"}<span class="map-loading"
          >正在載入教室位置…</span
        >{/if}
    </div>
  {:else}<div class="map-fallback" role="status">
      <Icon name="location" size={28} /><strong>文字版位置描述</strong>
      <p>地圖暫時無法載入，請依下方位置前往教室。</p>
    </div>{/if}
  <div class="map-caption">
    <strong>{room.building}・{room.floor} 樓</strong>
    <p>{room.location_text}</p>
    {#if !room.location_verified}<small
        >示範位置，尚未經校方確認。請向系所確認實際位置。</small
      >{/if}{#if room.latitude != null && room.longitude != null}<small
        >座標 {room.latitude.toFixed(6)}, {room.longitude.toFixed(6)}</small
      >{/if}
  </div>
</div>

<style>
  .campus {
    border: var(--border) solid var(--board);
  }
  .map-frame {
    position: relative;
    overflow: hidden;
    width: 100%;
    aspect-ratio: 700 / 440;
    background: var(--sand-deep);
    border: var(--border) solid var(--line-strong);
    border-radius: var(--radius);
  }
  .map-frame img {
    width: 100%;
    height: 100%;
    object-fit: contain;
  }
  .map-pin {
    position: absolute;
    display: flex;
    align-items: center;
    color: var(--danger);
    transform: translate(-50%, -70%);
  }
  .map-pin span {
    padding: 3px 7px;
    background: var(--board);
    color: var(--paper);
    font-family: var(--font-figure);
    font-size: 13px;
    font-weight: 700;
    letter-spacing: 0.04em;
  }
  .map-loading {
    position: absolute;
    bottom: 12px;
    left: 12px;
    padding: 5px 10px;
    background: var(--paper);
    border: 1px solid var(--line-strong);
    font-size: 13px;
  }
  .map-fallback {
    padding: 24px;
    background: var(--sand-deep);
    border: var(--border) dashed var(--line-strong);
    color: var(--text-muted);
    font-size: 14px;
  }
  .map-fallback :global(svg) {
    display: block;
    margin-bottom: 10px;
    color: var(--gold-line);
  }
  .map-fallback strong {
    display: block;
    color: var(--text);
  }
  .map-caption {
    margin-top: 14px;
    font-size: 14px;
  }
  .map-caption p {
    margin-top: 6px;
    color: var(--text-muted);
  }
  .map-caption small {
    display: block;
    margin-top: 6px;
    color: var(--text-muted);
    font-size: 13px;
  }
</style>
