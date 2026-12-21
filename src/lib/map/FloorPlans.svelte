<script lang="ts">
  import { get } from "svelte/store";
  import { api, message, session } from "#lib/api.ts";
  import { recall, remember } from "#lib/recall.ts";
  import { skeletonTimer } from "#lib/skeleton.ts";
  import { floorLabel } from "#lib/floor.ts";
  import type { Collection, Room } from "#lib/types.ts";
  import Bone from "#lib/ui/Bone.svelte";
  import Button from "#lib/ui/Button.svelte";
  import ConfirmModal from "#lib/ui/ConfirmModal.svelte";
  import EmptyState from "#lib/ui/EmptyState.svelte";
  import Pager from "#lib/ui/Pager.svelte";
  import Select from "#lib/ui/Select.svelte";
  import { showToast } from "#lib/ui/toast.ts";
  import { refOfRoom, type FloorPlan } from "./campus";
  import { forgetPlans } from "./data";
  import PlanEditor, { type Upload } from "./PlanEditor.svelte";
  import { shrinkPhoto } from "./photo";

  type RoomChoice = Pick<
    Room,
    "code" | "name" | "building" | "floor" | "equipment"
  >;
  let {
    rooms,
    onroomcreated,
  }: {
    rooms: RoomChoice[];
    /** A room added from the plan editor. */
    onroomcreated?: (room: Room) => void;
  } = $props();

  let plans = $state<FloorPlan[]>([]);
  let loading = $state(true);
  let error = $state("");
  let editing = $state<{ plan?: FloorPlan; upload?: Upload } | null>(null);
  let uploading = $state(false);
  let removing = $state<FloorPlan | null>(null);
  // How to take the photo, read before the file picker opens.
  let briefing = $state(false);
  let photo = $state<File | null>(null);
  let uploadError = $state("");
  let busy = $state(false);
  let picker = $state<HTMLInputElement>();
  let editor = $state<ReturnType<typeof PlanEditor>>();

  // The list: one building's plans or all, paged here (all are loaded).
  const PAGE_SIZES = [10, 20, 50];
  let building = $state("");
  let limit = $state(10);
  let offset = $state(0);
  // A plan's buildings are codes (INS, EE2); name each after the building
  // most of its rooms are listed under, matching rooms to the plans' own
  // codes the way the map does (refOfRoom: INS203 → INS, EE2B01 → EE2).
  const buildingName = $derived.by(() => {
    const refs = [...new Set(plans.flatMap((plan) => plan.building_codes))];
    const counts = new Map<string, Map<string, number>>();
    for (const room of rooms) {
      const ref = refOfRoom(room.code, refs);
      if (!ref) continue;
      const names = counts.get(ref) ?? new Map<string, number>();
      names.set(room.building, (names.get(room.building) ?? 0) + 1);
      counts.set(ref, names);
    }
    return new Map(
      [...counts].map(([ref, names]) => [
        ref,
        [...names].sort((a, b) => b[1] - a[1])[0][0],
      ]),
    );
  });
  const buildingOptions = $derived([
    { value: "", label: "所有系館" },
    ...[...new Set(plans.flatMap((plan) => plan.building_codes))]
      .sort()
      .map((ref) => ({
        value: ref,
        label: buildingName.get(ref) ?? ref,
        hint: ref,
        keywords: ref,
      })),
  ]);
  const shown = $derived(
    building
      ? plans.filter((plan) => plan.building_codes.includes(building))
      : plans,
  );
  // Kept on a real page when the list shrinks under it.
  const pageOffset = $derived(
    Math.min(
      offset,
      Math.max(0, Math.floor((shown.length - 1) / limit) * limit),
    ),
  );
  const page = $derived(shown.slice(pageOffset, pageOffset + limit));

  /** Run `next` once any unsaved plan is saved or given up. */
  export function leave(next: () => void) {
    if (editing && editor) editor.leave(next);
    else next();
  }

  // The list seen last shows at once while a fresh one comes.
  const KEPT = "admin:plans";
  function keep() {
    remember(get(session)?.user.id, KEPT, plans);
  }
  // Only the latest read may land: a plan saved or deleted reads again
  // (an earlier read may predate the change), and a list closed drops its
  // read, so an old answer never puts the old list back on screen or in
  // what is kept.
  let generation = 0;
  async function load() {
    const current = ++generation;
    const kept = recall<FloorPlan[]>(get(session)?.user.id, KEPT);
    if (kept) plans = kept;
    loading = !kept;
    error = "";
    const settle = skeletonTimer();
    try {
      const items = (await api<Collection<FloorPlan>>("/floor-plans")).items;
      if (loading) await settle();
      if (current !== generation) return;
      plans = items;
      keep();
    } catch (cause) {
      if (current !== generation) return;
      if (kept) showToast(message(cause), "error");
      else error = message(cause);
    } finally {
      if (current === generation) loading = false;
    }
  }
  $effect(() => {
    void load();
    return () => generation++;
  });

  // 上傳平面圖: tips and a photo picked in a dialog; 確定 sends it, and
  // the dialog stays (and cannot be closed) until it is read.
  function startUpload() {
    photo = null;
    uploadError = "";
    briefing = true;
  }

  function pick(file: File | undefined) {
    if (picker) picker.value = "";
    if (!file) return;
    photo = file;
    uploadError = "";
  }

  async function upload() {
    if (!photo || uploading) return;
    uploading = true;
    uploadError = "";
    try {
      const form = new FormData();
      // Shrunk to 2560 px first: a phone photo goes up as 1–2 MB.
      form.append("file", await shrinkPhoto(photo));
      // Uploaded here, squared up, then stored twice.
      const result = await api<Upload>("/admin/floor-plans/photos", {
        method: "POST",
        body: form,
        signal: AbortSignal.timeout(150_000),
      });
      briefing = false;
      editing = { upload: result };
    } catch (cause) {
      uploadError = message(cause);
    } finally {
      uploading = false;
    }
  }

  function saved(plan: FloorPlan) {
    plans = [...plans.filter((item) => item.id !== plan.id), plan].sort(
      (a, b) => a.id.localeCompare(b.id),
    );
    editing = null;
    keep();
    forgetPlans();
    void load();
  }

  async function remove() {
    if (!removing) return;
    busy = true;
    try {
      await api(`/admin/floor-plans/${removing.id}`, { method: "DELETE" });
      showToast(`已刪除「${removing.label}」。`);
      plans = plans.filter((item) => item.id !== removing!.id);
      if (!plans.some((item) => item.building_codes.includes(building)))
        building = "";
      removing = null;
      keep();
      forgetPlans();
      void load();
    } catch (cause) {
      showToast(message(cause), "error");
    } finally {
      busy = false;
    }
  }
</script>

<!-- Page size and turns above the list, turns again at its lower right. -->
{#snippet pager(top: boolean)}
  <Pager
    label={top ? "平面圖分頁" : "平面圖分頁（列表下方）"}
    sizes={top ? PAGE_SIZES : undefined}
    onsize={(size) => {
      limit = size;
      offset = 0;
    }}
    offset={pageOffset}
    {limit}
    total={shown.length}
    unit="張"
    disabled={!shown.length}
    onpage={(delta) => (offset = pageOffset + delta * limit)}
  />
{/snippet}

<section
  class="plans"
  aria-labelledby={editing ? "plans-title" : undefined}
  aria-label={editing ? undefined : "樓層平面圖"}
>
  {#if editing}
    <div class="head">
      <h2 id="plans-title">
        {editing.plan ? `編輯「${editing.plan.label}」` : "新增平面圖"}
      </h2>
    </div>
    <PlanEditor
      bind:this={editor}
      plan={editing.plan}
      upload={editing.upload}
      {rooms}
      others={plans.filter((plan) => plan.id !== editing?.plan?.id)}
      onsaved={saved}
      oncancel={() => (editing = null)}
      {onroomcreated}
    />
  {:else}
    <div class="head">
      <div class="filter">
        <Select
          label="系館"
          searchable
          searchPlaceholder="搜尋系館"
          options={buildingOptions}
          bind:value={building}
          onchange={() => (offset = 0)}
          disabled={!plans.length}
        />
      </div>
      <div class="upload">
        <Button variant="board" onclick={startUpload}>上傳平面圖</Button>
      </div>
    </div>
    {@render pager(true)}
    {#if error}
      <EmptyState icon="list" title="無法載入平面圖" body={error}>
        {#snippet actions()}<Button onclick={load}>重新載入</Button>{/snippet}
      </EmptyState>
    {:else if loading}
      <!-- The list's own rows, with placeholders where the text will be. -->
      <ul
        class="list"
        role="status"
        aria-label="正在載入平面圖"
        aria-busy="true"
      >
        {#each [150, 110, 130] as width (width)}
          <li>
            <div class="what">
              <span class="line"><Bone w={width} h={16} /></span>
              <span class="line sub"><Bone w={width + 120} h={13} /></span>
            </div>
            <div class="actions">
              <Bone w={58} h={36} />
              <Bone w={58} h={36} />
            </div>
          </li>
        {/each}
      </ul>
    {:else if !plans.length}
      <EmptyState
        icon="list"
        title="還沒有平面圖"
        body="上傳一張平面圖開始建立。"
      />
    {:else}
      <ul class="list">
        {#each page as plan (plan.id)}
          <li>
            <div class="what">
              <b>{plan.label}</b>
              <span class="sub"
                >{plan.building_codes.join("・")}・{floorLabel(
                  plan.floor,
                )}・標示
                {plan.rooms.length} 間教室{plan.photo ? "" : "・無照片"}</span
              >
            </div>
            <div class="actions">
              <Button size="sm" onclick={() => (editing = { plan })}
                >編輯</Button
              >
              <Button
                size="sm"
                variant="danger"
                onclick={() => (removing = plan)}>刪除</Button
              >
            </div>
          </li>
        {/each}
      </ul>
      <div class="foot">{@render pager(false)}</div>
    {/if}
  {/if}
</section>

<ConfirmModal
  bind:open={briefing}
  title="上傳平面圖"
  confirmLabel="確定"
  confirmVariant="board"
  confirmDisabled={!photo}
  busy={uploading}
  footerStatus={uploading ? "辨識照片中，完成後會開啟編輯器…" : undefined}
  onconfirm={upload}
>
  {#snippet summary()}
    <p>
      正對平面圖拍下整面、避開反光；上傳後自動框出房間，再修正並對應教室代碼。
    </p>
  {/snippet}
  <input
    bind:this={picker}
    type="file"
    accept="image/jpeg,image/png,image/webp"
    hidden
    onchange={(event) => pick(event.currentTarget.files?.[0])}
  />
  <div class="photo">
    <Button
      variant="secondary"
      disabled={uploading}
      onclick={() => picker?.click()}>{photo ? "重新選擇" : "選擇照片"}</Button
    >
    <span class="photo-name" class:empty={!photo}
      >{photo ? photo.name : "尚未選擇照片（JPG、PNG、WebP）"}</span
    >
  </div>
  {#if uploadError}<p class="upload-error" role="alert">{uploadError}</p>{/if}
</ConfirmModal>

<ConfirmModal
  open={!!removing}
  title="刪除平面圖？"
  confirmLabel="刪除"
  confirmVariant="danger"
  {busy}
  onconfirm={remove}
  onclose={() => (removing = null)}
>
  {#snippet summary()}
    <p>
      「{removing?.label}」和上面標示的 {removing?.rooms.length ?? 0}
      間教室位置會一起刪除，首頁地圖不再顯示這層。
    </p>
  {/snippet}
</ConfirmModal>

<style>
  .plans {
    display: grid;
    gap: 16px;
  }
  .head {
    display: flex;
    flex-wrap: wrap;
    gap: 8px 16px;
    align-items: center;
    justify-content: space-between;
  }
  .head:has(.filter) {
    align-items: end;
    justify-content: flex-start;
  }
  .photo {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 8px 12px;
  }
  .photo-name {
    min-width: 0;
    overflow-wrap: anywhere;
    font-weight: 700;
  }
  .photo-name.empty {
    color: var(--text-muted);
    font-weight: 400;
  }
  .upload-error {
    margin: 0;
    color: var(--danger);
  }
  .upload {
    display: flex;
    margin-left: auto;
  }
  .foot {
    display: flex;
    justify-content: flex-end;
  }
  .filter {
    flex: 0 1 212px;
    min-width: 140px;
  }
  h2 {
    margin: 0;
    font-size: 20px;
  }
  .list {
    display: grid;
    gap: 8px;
    margin: 0;
    padding: 0;
    list-style: none;
  }
  li {
    display: flex;
    flex-wrap: wrap;
    gap: 8px 16px;
    align-items: center;
    justify-content: space-between;
    padding: 12px 16px;
    border: var(--border) solid var(--board);
    background: var(--paper);
  }
  .what {
    display: grid;
    gap: 2px;
  }
  .sub {
    color: var(--text-muted);
    font-size: 14px;
  }
  .actions {
    display: flex;
    gap: 8px;
  }
  /* A placeholder as tall as the line of text it stands for. */
  .line {
    display: flex;
    align-items: center;
    height: 1lh;
  }
</style>
