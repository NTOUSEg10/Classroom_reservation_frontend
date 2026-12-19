<script lang="ts">
  import { untrack } from "svelte";
  import { api, json, message } from "#lib/api.ts";
  import { formatDateTime } from "#lib/time.ts";
  import type { RoomClosure } from "#lib/types.ts";
  import Button from "#lib/ui/Button.svelte";
  import ConfirmModal from "#lib/ui/ConfirmModal.svelte";
  import { showToast } from "#lib/ui/toast.ts";
  import RoomClosureChoices from "./RoomClosureChoices.svelte";

  let {
    batch,
    history,
    now,
    onclose,
    onreleased,
  }: {
    batch: RoomClosure;
    history: RoomClosure[];
    now: number;
    onclose: () => void;
    onreleased: () => void;
  } = $props();

  const choices = $derived(batch.rooms.filter((room) => !room.released_at));
  let selected = $state(untrack(() => choices.map((room) => room.id)));
  let busy = $state(false);
  let error = $state("");

  function hasOverlappingClosure(roomId: string) {
    const start = Math.max(now, Date.parse(batch.starts_at));
    const end = Date.parse(batch.ends_at);
    return history.some(
      (other) =>
        other.id !== batch.id &&
        Date.parse(other.starts_at) < end &&
        Date.parse(other.ends_at) > start &&
        other.rooms.some((room) => room.id === roomId && !room.released_at),
    );
  }

  async function release() {
    if (!selected.length) return;
    busy = true;
    error = "";
    try {
      const result = await api<{ released_count: number }>(
        `/admin/room-closures/${batch.id}/release`,
        { method: "POST", body: json({ room_ids: selected }) },
      );
      showToast(
        result.released_count
          ? `已解除 ${result.released_count} 間教室的批次停借。`
          : "所選教室已解除或停借已到期。",
      );
      onreleased();
    } catch (cause) {
      error = message(cause);
    } finally {
      busy = false;
    }
  }
</script>

<ConfirmModal
  open
  {onclose}
  title="恢復借用"
  {busy}
  wide
  confirmLabel="確認恢復所選教室"
  confirmVariant="board"
  confirmDisabled={!selected.length}
  onconfirm={release}
>
  <p>
    {batch.reason}・{formatDateTime(batch.starts_at)} 至
    {formatDateTime(batch.ends_at)}
  </p>
  <div class="toolbar">
    <span>已選 {selected.length} 間教室</span>
    <Button
      size="sm"
      disabled={busy}
      onclick={() => (selected = choices.map((room) => room.id))}
      >選取整批</Button
    >
  </div>
  <RoomClosureChoices
    label="要恢復的教室"
    {choices}
    bind:selected
    disabled={busy}
  >
    {#snippet children(room)}
      <b>{room.code}・{room.name}</b>
      {#if hasOverlappingClosure(room.id)}
        <small>另有停借，重疊時段維持停借</small>
      {/if}
    {/snippet}
  </RoomClosureChoices>
  <p class="note">已取消的預約維持取消。</p>
  {#if error}<p class="error" role="alert">{error}</p>{/if}
</ConfirmModal>

<style>
  p {
    margin: 0;
  }
  .toolbar {
    display: flex;
    align-items: center;
    flex-wrap: wrap;
    justify-content: space-between;
    gap: 8px 16px;
  }
  .note {
    color: var(--text-muted);
    font-size: 13px;
  }
  .error {
    color: var(--danger);
  }
</style>
