<script lang="ts">
  import type { Room } from "#lib/types.ts";
  import CampusMap from "#lib/map/CampusMap.svelte";
  let { room }: { room: Room } = $props();
</script>

<div class="room-map">
  <div class="campus">
    <CampusMap rooms={[room]} marked={room.code} />
  </div>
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
