<script lang="ts">
  import { api, json, message } from "#lib/api.ts";
  import { EQUIPMENT_CHOICES } from "#lib/equipment.ts";
  import { floorLabel } from "#lib/floor.ts";
  import type { Room } from "#lib/types.ts";
  import Button from "#lib/ui/Button.svelte";
  import ConfirmModal from "#lib/ui/ConfirmModal.svelte";
  import Field from "#lib/ui/Field.svelte";
  import Hint from "#lib/ui/Hint.svelte";
  import Segmented from "#lib/ui/Segmented.svelte";
  import Select from "#lib/ui/Select.svelte";
  import Stepper from "#lib/ui/Stepper.svelte";
  import ToggleChip from "#lib/ui/ToggleChip.svelte";
  import {
    buildingOptions,
    floorFromNumber,
    roomCodeFor,
  } from "#lib/ui/buildings.ts";
  import { checks, hideTip, type Problem } from "#lib/ui/tip.ts";
  import { showToast } from "#lib/ui/toast.ts";

  type RoomChoice = Pick<Room, "code" | "building" | "equipment">;
  // Same limits as the backend (RoomCreate) and the CSV import.
  const CODE_PATTERN = "[A-Za-z0-9][A-Za-z0-9._\\-]{0,39}";

  /** What the form starts with, e.g. from a box on a floor plan. */
  export type RoomDraft = {
    building?: string;
    /** The building code to put before the number, e.g. the plan's own. */
    prefix?: string;
    /** The number on the door (109); the code and name follow from it. */
    number: string;
    floor: number;
  };

  let {
    rooms,
    disabled = false,
    label = "新增教室",
    size,
    variant = "board",
    draft,
    oncreated,
  }: {
    rooms: RoomChoice[];
    disabled?: boolean;
    /** The button's text. */
    label?: string;
    size?: "sm";
    variant?: "board" | "secondary";
    /** Asked on each open, so it follows what is on screen then. */
    draft?: () => RoomDraft;
    oncreated: (room: Room) => void | Promise<void>;
  } = $props();

  const formId = `room-create-${Math.random().toString(36).slice(2, 9)}`;
  // Only buildings that already have rooms: a new building needs its map first.
  const buildings = $derived(buildingOptions(rooms));
  // The usual equipment first (what the search filters on), then the other
  // tags rooms already carry, most common first.
  const knownEquipment = $derived.by(() => {
    const counts = new Map<string, number>();
    for (const room of rooms)
      for (const item of room.equipment)
        if (!EQUIPMENT_CHOICES.includes(item))
          counts.set(item, (counts.get(item) ?? 0) + 1);
    return [
      ...EQUIPMENT_CHOICES,
      ...[...counts]
        .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
        .map(([item]) => item),
    ];
  });

  let open = $state(false);
  let busy = $state(false);
  let error = $state("");
  let number = $state("");
  let code = $state("");
  let name = $state("");
  let building = $state<string>();
  let floor = $state(1);
  // Code, name and floor follow the building and number until typed over.
  let codeTyped = false;
  let nameTyped = false;
  let floorSet = false;
  // The draft's code prefix holds until another building is picked.
  let draftPrefix: string | undefined;
  function follow() {
    const prefix =
      draftPrefix ?? buildings.find((item) => item.value === building)?.hint;
    if (!codeTyped) code = roomCodeFor(prefix, number);
    if (!nameTyped)
      name = building && number.trim() ? `${building} ${number.trim()}` : "";
    const read = floorFromNumber(number);
    if (!floorSet && read !== undefined) floor = read;
  }
  let capacity = $state<number | null>(null);
  let picked = $state<string[]>([]);
  let locationText = $state("");
  let active = $state<"on" | "off">("on");
  let buildingBox = $state<HTMLDivElement>();
  let codeField = $state<HTMLInputElement>();

  const takenCode = $derived(
    rooms.some((room) => room.code.toUpperCase() === code.trim().toUpperCase()),
  );

  function start() {
    const start = draft?.();
    number = start?.number ?? "";
    building = buildings.some((item) => item.value === start?.building)
      ? start?.building
      : undefined;
    floor = start?.floor ?? 1;
    // A plan's floor is known: the number does not override it.
    floorSet = start !== undefined;
    draftPrefix = start?.prefix || undefined;
    codeTyped = false;
    nameTyped = false;
    follow();
    capacity = null;
    picked = [];
    locationText = "";
    active = "on";
    error = "";
    open = true;
  }

  // Floors go by − / ＋ only and skip 0: B1F sits right below 1F.
  const LOWEST_FLOOR = -20;
  const HIGHEST_FLOOR = 100;
  function stepFloor(delta: 1 | -1) {
    let next = floor + delta;
    if (next === 0) next += delta;
    floor = Math.min(HIGHEST_FLOOR, Math.max(LOWEST_FLOOR, next));
    floorSet = true;
  }

  function problems(): Problem[] {
    const found: Problem[] = [];
    if (codeField && code.trim() && takenCode)
      found.push({ field: codeField, text: "這個教室代碼已經有了" });
    const trigger = buildingBox?.querySelector("button");
    if (trigger && !building)
      found.push({ field: trigger, text: "請選擇系館" });
    return found;
  }

  async function submit() {
    if (busy) return;
    busy = true;
    error = "";
    try {
      const room = await api<Room>("/admin/rooms", {
        method: "POST",
        body: json({
          code: code.trim(),
          name: name.trim(),
          building,
          floor,
          capacity,
          equipment: knownEquipment.filter((item) => picked.includes(item)),
          location_text: locationText.trim(),
          active: active === "on",
        }),
      });
      open = false;
      showToast(
        `已新增 ${room.code}・${room.name}。${room.active ? "" : "目前暫停借用，可在列表恢復。"}`,
      );
      await oncreated(room);
    } catch (cause) {
      error = message(cause);
    } finally {
      busy = false;
    }
  }
</script>

<div class="room-create">
  <Button {variant} {size} disabled={disabled || busy} onclick={start}
    >{label}</Button
  >
</div>

<ConfirmModal
  bind:open
  eyebrow="ROOM・新增教室"
  title="新增教室"
  confirmLabel="新增教室"
  confirmVariant="board"
  form={formId}
  {busy}
  wide
  compact
>
  {#if open}
    <form
      id={formId}
      class="room-form"
      use:checks={{ extra: problems }}
      onsubmit={(event) => {
        event.preventDefault();
        void submit();
      }}
    >
      <div class="row">
        <div bind:this={buildingBox}>
          <Select
            label="系館"
            options={buildings}
            bind:value={building}
            placeholder="選擇系館"
            searchable
            searchPlaceholder="搜尋系館或代號"
            menuMinWidth={280}
            disabled={busy}
            onchange={() => {
              const trigger = buildingBox?.querySelector("button");
              if (trigger) hideTip(trigger);
              draftPrefix = undefined;
              follow();
            }}
          />
        </div>
        <Field label="教室號碼" hint="門牌上的號碼，例如 109、B01。">
          <input
            bind:value={number}
            oninput={(event) => {
              number = event.currentTarget.value;
              follow();
            }}
            maxlength="20"
            autocomplete="off"
            spellcheck="false"
            placeholder="例如 109"
            disabled={busy}
          />
        </Field>
      </div>
      <div class="row">
        <Field label="教室代碼" hint="依系館與號碼帶入，可修改；存成大寫。">
          <input
            bind:this={codeField}
            bind:value={code}
            oninput={() => (codeTyped = true)}
            required
            maxlength="40"
            pattern={CODE_PATTERN}
            autocomplete="off"
            spellcheck="false"
            placeholder="例如 ECG109"
            disabled={busy}
          />
        </Field>
        <Field label="教室名稱" hint="依系館與號碼帶入，可修改。">
          <input
            bind:value={name}
            oninput={() => (nameTyped = true)}
            required
            maxlength="100"
            placeholder="例如 電資暨綜合教學大樓 109"
            disabled={busy}
          />
        </Field>
      </div>
      <div class="numbers">
        <!-- Not a Field: its <label> would pass clicks to the − button. -->
        <div class="floor" role="group" aria-labelledby="{formId}-floor">
          <span class="field-label" id="{formId}-floor">樓層</span>
          <div class="floor-control">
            <button
              type="button"
              aria-label="往下一層"
              disabled={busy || floor <= LOWEST_FLOOR}
              onclick={() => stepFloor(-1)}>−</button
            >
            <output class="floor-value" aria-live="polite"
              >{floorLabel(floor)}</output
            >
            <button
              type="button"
              aria-label="往上一層"
              disabled={busy || floor >= HIGHEST_FLOOR}
              onclick={() => stepFloor(1)}>＋</button
            >
          </div>
          <span class="foot"
            ><Hint>按 − ＋ 調整，地下室為 B1F、B2F。</Hint></span
          >
        </div>
        <Field label="容納人數（選填）" hint="校方未提供可留空。" figure>
          <Stepper
            bind:value={capacity}
            name="容納人數"
            unit="人"
            min={1}
            max={1000}
            placeholder="未提供"
          />
        </Field>
      </div>
      <div class="equipment">
        <span class="field-label">設備（選填）</span>
        <div class="chips" role="group" aria-label="設備">
          {#each knownEquipment as item (item)}
            <ToggleChip
              label={item}
              pressed={picked.includes(item)}
              onchange={(on) =>
                (picked = on
                  ? [...picked, item]
                  : picked.filter((value) => value !== item))}
            />
          {/each}
        </div>
      </div>
      <Field
        label="位置說明（選填）"
        hint="系館與樓層會自動顯示，這裡寫怎麼走。"
        count={{ length: locationText.length, max: 1000 }}
      >
        <textarea
          bind:value={locationText}
          rows="3"
          maxlength="1000"
          placeholder="例如：資工系館二樓，電梯出來右轉第二間。"
          disabled={busy}></textarea>
      </Field>
      <div class="status">
        <span class="field-label">借用狀態</span>
        <Segmented
          label="借用狀態"
          options={[
            { value: "on", label: "開放借用" },
            { value: "off", label: "暫停借用" },
          ]}
          bind:value={active}
        />
      </div>
      {#if !draft}
        <p class="note">新增後，可到「平面圖」頁把教室標在平面圖上。</p>
      {/if}
      {#if error}<p class="note alarm" role="alert">{error}</p>{/if}
    </form>
  {/if}
</ConfirmModal>

<style>
  .room-create {
    display: flex;
  }
  .room-form {
    display: grid;
    gap: 12px;
  }
  .row {
    display: grid;
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: 8px 12px;
    align-items: start;
  }
  .numbers {
    display: flex;
    flex-wrap: wrap;
    gap: 8px 24px;
  }
  /* Field's full-width input rule ties with Stepper's own and wins, so the
     field grew past its column into the next one. Keep it a few digits wide. */
  .room-form .numbers :global(.stepper input) {
    width: 88px;
  }
  /* 未提供 at the 26px figure size would not fit in 88px. */
  .room-form .numbers :global(.stepper input::placeholder) {
    font-size: 18px;
  }
  .floor {
    display: flex;
    flex-direction: column;
    gap: 6px;
    font-size: 16px;
    line-height: 1.5;
  }
  /* Drawn like Stepper, with a read-only value in place of its input. */
  .floor-control {
    display: inline-flex;
    align-self: flex-start;
    align-items: stretch;
    gap: 6px;
  }
  .floor-value {
    display: grid;
    place-items: center;
    width: 88px;
    height: var(--control-height);
    border-bottom: 3px solid var(--board);
    background: var(--sand);
    font-family: var(--font-figure);
    font-size: 26px;
    font-weight: 700;
    line-height: 1;
  }
  .floor-control button {
    flex: none;
    width: var(--control-height);
    min-height: var(--control-height);
    border: 2px solid var(--board);
    background: var(--paper);
    color: var(--board);
    font-size: 22px;
    font-weight: 700;
    line-height: 1;
    cursor: pointer;
    transition: background var(--duration-fast) var(--ease-out);
  }
  .floor-control button:hover:not(:disabled) {
    background: var(--gold-pale);
  }
  .floor-control button:active:not(:disabled) {
    translate: 0 2px;
  }
  .floor-control button:focus-visible {
    outline: 3px solid var(--gold-line);
    outline-offset: 2px;
  }
  .floor-control button:disabled {
    border-style: dashed;
    color: var(--text-muted);
    background: var(--sand-deep);
    cursor: not-allowed;
  }
  .foot {
    display: flex;
  }
  .equipment,
  .status {
    display: grid;
    gap: 6px;
    justify-items: start;
  }
  .chips {
    display: flex;
    flex-wrap: wrap;
    gap: 6px 8px;
  }
  .note {
    margin: 0;
    color: var(--text-muted);
    font-size: 13px;
  }
  .alarm {
    color: var(--danger);
  }
  @media (max-width: 640px) {
    .row {
      grid-template-columns: minmax(0, 1fr);
    }
  }
</style>
