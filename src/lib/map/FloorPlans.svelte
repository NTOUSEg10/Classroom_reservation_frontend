<script lang="ts">
  import { api, message } from "#lib/api.ts";
  import { floorLabel } from "#lib/floor.ts";
  import type { Collection, Room } from "#lib/types.ts";
  import Button from "#lib/ui/Button.svelte";
  import ConfirmModal from "#lib/ui/ConfirmModal.svelte";
  import EmptyState from "#lib/ui/EmptyState.svelte";
  import LoadingShape from "#lib/ui/LoadingShape.svelte";
  import Pager from "#lib/ui/Pager.svelte";
  import Select from "#lib/ui/Select.svelte";
  import { showToast } from "#lib/ui/toast.ts";
  import type { FloorPlan } from "./campus";
  import { forgetPlans } from "./data";
  import PlanEditor, { type Upload } from "./PlanEditor.svelte";

  type RoomChoice = Pick<Room, "code" | "name" | "building" | "floor">;
  let { rooms }: { rooms: RoomChoice[] } = $props();

  let plans = $state<FloorPlan[]>([]);
  let loading = $state(true);
  let error = $state("");
  let editing = $state<{ plan?: FloorPlan; upload?: Upload } | null>(null);
  let uploading = $state(false);
  let removing = $state<FloorPlan | null>(null);
  let busy = $state(false);
  let picker = $state<HTMLInputElement>();
  let editor = $state<ReturnType<typeof PlanEditor>>();

  // The list: one building's plans or all, paged here (all are loaded).
  const PAGE_SIZES = [10, 20, 50];
  let building = $state("");
  let limit = $state(10);
  let offset = $state(0);
  // A plan's buildings are codes (INS); name each after the building most
  // of its rooms are listed under.
  const buildingName = $derived.by(() => {
    const counts = new Map<string, Map<string, number>>();
    for (const room of rooms) {
      const ref = room.code.slice(0, 3).toUpperCase();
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

  async function load() {
    loading = true;
    error = "";
    try {
      plans = (await api<Collection<FloorPlan>>("/floor-plans")).items;
    } catch (cause) {
      error = message(cause);
    } finally {
      loading = false;
    }
  }
  $effect(() => {
    void load();
  });

  async function upload(file: File | undefined) {
    if (!file) return;
    if (file.size > 15 * 1024 * 1024)
      return showToast("照片不能超過 15MB。", "error");
    uploading = true;
    try {
      const form = new FormData();
      form.append("file", file);
      // A 15 MB photo: uploaded here, squared up, then stored twice.
      const result = await api<Upload>("/admin/floor-plans/photos", {
        method: "POST",
        body: form,
        signal: AbortSignal.timeout(150_000),
      });
      editing = { upload: result };
    } catch (cause) {
      showToast(message(cause), "error");
    } finally {
      uploading = false;
      if (picker) picker.value = "";
    }
  }

  function saved(plan: FloorPlan) {
    plans = [...plans.filter((item) => item.id !== plan.id), plan].sort(
      (a, b) => a.id.localeCompare(b.id),
    );
    editing = null;
    forgetPlans();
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
      forgetPlans();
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
      <input
        bind:this={picker}
        type="file"
        accept="image/jpeg,image/png,image/webp"
        hidden
        onchange={(event) => upload(event.currentTarget.files?.[0])}
      />
      <Button
        variant="board"
        disabled={uploading}
        onclick={() => picker?.click()}
        >{uploading ? "辨識照片中…" : "上傳平面圖"}</Button
      >
    </div>
    {@render pager(true)}
    {#if error}
      <EmptyState icon="list" title="無法載入平面圖" body={error}>
        {#snippet actions()}<Button onclick={load}>重新載入</Button>{/snippet}
      </EmptyState>
    {:else if loading}
      <LoadingShape kind="table" count={2} label="正在載入平面圖" />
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
  .head > :global(button) {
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
</style>
