<script lang="ts">
  import { untrack } from "svelte";
  import { beforeNavigate, goto } from "$app/navigation";
  import { api, ApiError, json, message } from "#lib/api.ts";
  import { floorLabel } from "#lib/floor.ts";
  import type { Room } from "#lib/types.ts";
  import Button from "#lib/ui/Button.svelte";
  import ConfirmModal from "#lib/ui/ConfirmModal.svelte";
  import Field from "#lib/ui/Field.svelte";
  import Hint from "#lib/ui/Hint.svelte";
  import Segmented from "#lib/ui/Segmented.svelte";
  import Select from "#lib/ui/Select.svelte";
  import { showToast } from "#lib/ui/toast.ts";
  import type { FloorPlan, Point } from "./campus";
  import {
    bigEnough,
    bodyOf,
    boxesOf,
    defaultCrop,
    doorNumber,
    draftBoxes,
    holdsRoom,
    KINDS,
    MAX_ZOOM,
    moveRect,
    newKey,
    panView,
    placePlan,
    resizeRect,
    spanRect,
    wholeRect,
    zoomView,
    type Box,
    type Corner,
    type Rect,
  } from "./planEditor";

  /** POST /api/admin/floor-plans/photos */
  export interface Upload {
    photo: string;
    url: string | null;
    lines_url: string | null;
    width: number;
    height: number;
    sign_found: boolean;
    rooms: Point[][];
    /** Suggested view box around the building, if its walls were found. */
    crop: [number, number, number, number] | null;
  }
  type RoomChoice = Pick<Room, "code" | "name" | "building" | "floor">;

  let {
    plan,
    upload,
    rooms,
    others,
    onsaved,
    oncancel,
  }: {
    /** The plan being edited, or none for a new one from `upload`. */
    plan?: FloorPlan;
    upload?: Upload;
    rooms: RoomChoice[];
    /** The other saved plans: a new plan may replace one of them. */
    others: FloorPlan[];
    onsaved: (plan: FloorPlan) => void;
    oncancel: () => void;
  } = $props();

  // ----- the plan's own fields -----
  // svelte-ignore state_referenced_locally
  let codes = $state<string[]>(plan ? [...plan.building_codes] : []);
  // svelte-ignore state_referenced_locally
  let floor = $state(plan?.floor ?? 1);
  // svelte-ignore state_referenced_locally
  let label = $state(plan?.label ?? "");
  // svelte-ignore state_referenced_locally
  let labelEdited = $state(!!plan);
  // svelte-ignore state_referenced_locally
  const photo = plan ? (plan.photo ?? null) : (upload?.photo ?? null);
  // svelte-ignore state_referenced_locally
  let photoUrl = $state<string | null>(upload?.url ?? null);
  // svelte-ignore state_referenced_locally
  let linesUrl = $state<string | null>(upload?.lines_url ?? null);
  // svelte-ignore state_referenced_locally
  const firstBoxes = plan ? boxesOf(plan) : draftBoxes(upload?.rooms ?? []);
  let boxes = $state<Box[]>(firstBoxes);
  // The squared-up photo's size: plan units are its pixels. A saved plan
  // learns it when the photo loads; until then its crop is all there is.
  // svelte-ignore state_referenced_locally
  let imageSize = $state<[number, number]>(
    upload
      ? [upload.width, upload.height]
      : plan
        ? [
            plan.view_box[0] + plan.view_box[2],
            plan.view_box[1] + plan.view_box[3],
          ]
        : [1000, 700],
  );
  const bounds = $derived<[number, number, number, number]>([
    0,
    0,
    imageSize[0],
    imageSize[1],
  ]);
  // The part of the photo on screen: zoom and pan change it.
  // svelte-ignore state_referenced_locally
  let view = $state<Rect>({
    x: 0,
    y: 0,
    w: imageSize[0],
    h: imageSize[1],
  });
  const zoom = $derived(bounds[2] / view.w);
  // A saved plan's photo turns out bigger than its crop: show all of it.
  $effect(() => {
    const [width, height] = imageSize;
    if (untrack(() => zoom) <= 1.001)
      view = { x: 0, y: 0, w: width, h: height };
  });
  function zoomBy(factor: number, at?: Point) {
    view = zoomView(
      view,
      bounds,
      factor,
      at ?? [view.x + view.w / 2, view.y + view.h / 2],
    );
  }
  function fitView() {
    view = { x: 0, y: 0, w: bounds[2], h: bounds[3] };
  }
  function wheel(event: WheelEvent) {
    event.preventDefault();
    zoomBy(Math.exp(-event.deltaY * 0.0015), toPlan(event));
  }
  // Space held (or the middle button) pans whatever the tool.
  let spaceDown = $state(false);

  // What the homepage shows of it (the plan's view_box).
  // svelte-ignore state_referenced_locally
  const firstCrop = plan
    ? plan.view_box
    : (upload?.crop ??
      defaultCrop(firstBoxes, [upload?.width ?? 1000, upload?.height ?? 700]));
  let crop = $state<Rect>({
    x: firstCrop[0],
    y: firstCrop[1],
    w: firstCrop[2],
    h: firstCrop[3],
  });
  // svelte-ignore state_referenced_locally
  const id = plan?.id;

  // Buildings are the first three letters of their room codes (INS203).
  const buildings = $derived.by(() => {
    const names = new Map<string, Map<string, number>>();
    for (const room of rooms) {
      const ref = room.code.slice(0, 3).toUpperCase();
      if (!/^[A-Z0-9]{3}$/.test(ref)) continue;
      const counts = names.get(ref) ?? new Map<string, number>();
      counts.set(room.building, (counts.get(room.building) ?? 0) + 1);
      names.set(ref, counts);
    }
    return [...names]
      .map(([ref, counts]) => ({
        value: ref,
        label: ref,
        hint: [...counts].sort((a, b) => b[1] - a[1])[0][0],
        keywords: [...counts.keys()].join(" "),
      }))
      .sort((a, b) => a.value.localeCompare(b.value));
  });
  const nameOf = (ref: string) =>
    buildings.find((item) => item.value === ref)?.hint ?? ref;
  const autoLabel = $derived(
    codes.length
      ? `${[...new Set(codes.map(nameOf))].join("／")} ${floorLabel(floor)}`
      : "",
  );
  $effect(() => {
    if (!labelEdited) label = autoLabel;
  });
  const target = $derived(
    id || !codes.length ? undefined : placePlan(codes, floor, others),
  );
  const planKey = $derived(id ?? target?.id ?? "");
  const replaces = $derived(target?.replaces);

  function stepFloor(delta: 1 | -1) {
    let next = floor + delta;
    if (next === 0) next += delta;
    floor = Math.min(100, Math.max(-20, next));
  }

  // ----- rooms that can go on this plan -----
  const placeable = $derived(
    rooms
      .filter((room) =>
        codes.some(
          (ref) =>
            room.code.startsWith(ref) &&
            /^[0-9B]/.test(room.code.slice(ref.length)),
        ),
      )
      .sort(
        (a, b) =>
          Number(Number(b.floor) === floor) -
            Number(Number(a.floor) === floor) || a.code.localeCompare(b.code),
      ),
  );
  const placed = $derived(
    new Set(boxes.filter((box) => box.code).map((box) => box.code)),
  );
  function codeOptions(current: string) {
    return [
      { value: "", label: "不對應教室" },
      ...placeable
        .filter((room) => room.code === current || !placed.has(room.code))
        .map((room) => ({
          value: room.code,
          label: room.code,
          hint: `${room.name}・${floorLabel(room.floor)}`,
        })),
    ];
  }
  const unnamed = $derived(
    boxes.filter((box) => box.kind === "room" && !box.code).length,
  );

  // ----- drawing -----
  type Tool = "select" | "draw" | "grab" | "crop";
  let tool = $state<Tool>("select");
  let selectedKey = $state<number | null>(null);
  const selected = $derived(boxes.find((box) => box.key === selectedKey));
  let underlay = $state<"photo" | "lines" | "none">("photo");
  const underlayUrl = $derived(
    underlay === "photo" ? photoUrl : underlay === "lines" ? linesUrl : null,
  );
  let svg = $state<SVGSVGElement>();
  let canvasWidth = $state(0);
  // Plan units per screen pixel: handles and text keep their screen size.
  const unit = $derived(canvasWidth ? view.w / canvasWidth : 1);

  type Drag =
    | { mode: "draw"; from: Point; to: Point }
    | { mode: "move"; key: number; from: Point; moved: boolean }
    | { mode: "resize"; key: number; corner: Corner }
    | { mode: "grab"; at: Point }
    | { mode: "crop-move"; from: Point }
    | { mode: "pan"; from: [number, number]; start: Rect; moved: boolean }
    | { mode: "crop"; corner: Corner };
  let drag = $state<Drag | null>(null);
  let grabbing = $state(false);
  let dirty = $state(false);

  // Undo: snapshots of the boxes before each change.
  const history: string[] = [];
  let undoable = $state(0);
  function remember() {
    history.push(JSON.stringify(boxes));
    if (history.length > 50) history.shift();
    undoable = history.length;
    dirty = true;
  }
  function forget() {
    history.pop();
    undoable = history.length;
  }
  function undo() {
    const last = history.pop();
    undoable = history.length;
    if (!last) return;
    boxes = JSON.parse(last);
    if (!boxes.some((box) => box.key === selectedKey)) selectedKey = null;
  }

  function toPlan(event: MouseEvent): Point {
    const matrix = svg?.getScreenCTM();
    if (!matrix) return [0, 0];
    const point = new DOMPoint(event.clientX, event.clientY).matrixTransform(
      matrix.inverse(),
    );
    return [point.x, point.y];
  }

  function startPan(event: PointerEvent) {
    event.preventDefault();
    svg?.setPointerCapture(event.pointerId);
    drag = {
      mode: "pan",
      from: [event.clientX, event.clientY],
      start: view,
      moved: false,
    };
  }
  function startCanvas(event: PointerEvent) {
    if (event.button === 1 || (event.button === 0 && spaceDown))
      return startPan(event);
    if (event.button !== 0 || grabbing) return;
    const at = toPlan(event);
    svg?.setPointerCapture(event.pointerId);
    if (tool === "draw") drag = { mode: "draw", from: at, to: at };
    else if (tool === "grab") drag = { mode: "grab", at };
    else if (tool === "crop") {
      const inside =
        at[0] >= crop.x &&
        at[0] <= crop.x + crop.w &&
        at[1] >= crop.y &&
        at[1] <= crop.y + crop.h;
      if (inside) drag = { mode: "crop-move", from: at };
      else startPan(event);
    } else startPan(event); // a plain click still deselects (endCanvas)
  }
  function startBox(event: PointerEvent, box: Box) {
    if (tool !== "select" || event.button !== 0 || spaceDown) return;
    event.stopPropagation();
    selectedKey = box.key;
    svg?.setPointerCapture(event.pointerId);
    remember();
    drag = { mode: "move", key: box.key, from: toPlan(event), moved: false };
  }
  function startCorner(event: PointerEvent, box: Box, corner: Corner) {
    if (event.button !== 0) return;
    event.stopPropagation();
    svg?.setPointerCapture(event.pointerId);
    remember();
    drag = { mode: "resize", key: box.key, corner };
  }
  function moveCanvas(event: PointerEvent) {
    const current = drag;
    if (!current) return;
    if (current.mode === "pan") {
      const dx = event.clientX - current.from[0];
      const dy = event.clientY - current.from[1];
      if (Math.abs(dx) + Math.abs(dy) > 3) current.moved = true;
      const scale = current.start.w / Math.max(canvasWidth, 1);
      view = panView(current.start, bounds, -dx * scale, -dy * scale);
      return;
    }
    const at = toPlan(event);
    if (current.mode === "crop-move") {
      const next = moveRect(
        crop,
        at[0] - current.from[0],
        at[1] - current.from[1],
        bounds,
      );
      current.from = [
        current.from[0] + next.x - crop.x,
        current.from[1] + next.y - crop.y,
      ];
      crop = next;
      dirty = true;
    } else if (current.mode === "crop") {
      crop = resizeRect(crop, current.corner, at, bounds);
      dirty = true;
    } else if (current.mode === "draw") current.to = at;
    else if (current.mode === "move" || current.mode === "resize") {
      const index = boxes.findIndex((box) => box.key === current.key);
      if (index < 0) return;
      const box = boxes[index];
      if (current.mode === "move") {
        const next = moveRect(
          box,
          at[0] - current.from[0],
          at[1] - current.from[1],
          bounds,
        );
        current.from = [
          current.from[0] + next.x - box.x,
          current.from[1] + next.y - box.y,
        ];
        if (next.x !== box.x || next.y !== box.y) current.moved = true;
        boxes[index] = { ...box, ...next };
      } else
        boxes[index] = {
          ...box,
          ...resizeRect(box, current.corner, at, bounds),
        };
    }
  }
  function endCanvas() {
    const done = drag;
    drag = null;
    if (!done) return;
    if (done.mode === "pan" && !done.moved && tool === "select")
      selectedKey = null;
    if (done.mode === "move" && !done.moved) forget();
    if (done.mode === "draw") {
      const rect = spanRect(done.from, done.to, bounds);
      if (!bigEnough(rect)) return;
      remember();
      const box: Box = {
        key: newKey(),
        kind: "room",
        ...rect,
        label: "",
        code: "",
      };
      boxes.push(box);
      selectedKey = box.key;
    }
    if (done.mode === "grab") void grab(done.at);
  }

  async function grab(at: Point) {
    if (!photo) return;
    grabbing = true;
    try {
      const result = await api<{ points: Point[] }>(
        `/admin/floor-plans/photos/${photo}/grab`,
        { method: "POST", body: json({ x: at[0], y: at[1] }) },
      );
      const [box] = draftBoxes([result.points]);
      const same = boxes.find(
        (item) =>
          Math.abs(item.x - box.x) < 2 &&
          Math.abs(item.y - box.y) < 2 &&
          Math.abs(item.w - box.w) < 2 &&
          Math.abs(item.h - box.h) < 2,
      );
      if (same) {
        selectedKey = same.key;
        showToast("這間已經框好了。");
        return;
      }
      remember();
      boxes.push(box);
      selectedKey = box.key;
    } catch (cause) {
      showToast(message(cause), "error");
    } finally {
      grabbing = false;
    }
  }

  function remove(key: number) {
    remember();
    boxes = boxes.filter((box) => box.key !== key);
    if (selectedKey === key) selectedKey = null;
  }
  function edit(change: Partial<Box>) {
    const index = boxes.findIndex((box) => box.key === selectedKey);
    if (index < 0) return;
    remember();
    const box = { ...boxes[index], ...change };
    // A room's label is its door number unless someone typed another.
    if (
      change.code !== undefined &&
      (!box.label || box.label === doorNumber(boxes[index].code, codes))
    )
      box.label = change.code ? doorNumber(change.code, codes) : "";
    boxes[index] = box;
  }

  function keydown(event: KeyboardEvent) {
    const target = event.target as HTMLElement;
    if (target.closest("input, textarea, [role='listbox'], button")) return;
    if (event.key === " ") {
      event.preventDefault(); // pan, not scroll the page
      spaceDown = true;
    } else if (event.key === "+" || event.key === "=") zoomBy(1.5);
    else if (event.key === "-") zoomBy(1 / 1.5);
    else if (event.key === "0") fitView();
    else if ((event.metaKey || event.ctrlKey) && event.key === "z") {
      event.preventDefault();
      undo();
    } else if (event.key === "Escape") selectedKey = null;
    else if (
      selected &&
      (event.key === "Delete" || event.key === "Backspace")
    ) {
      event.preventDefault();
      remove(selected.key);
    } else if (selected && event.key.startsWith("Arrow")) {
      event.preventDefault();
      const step = event.shiftKey ? 10 : 1;
      const dx =
        event.key === "ArrowLeft"
          ? -step
          : event.key === "ArrowRight"
            ? step
            : 0;
      const dy =
        event.key === "ArrowUp" ? -step : event.key === "ArrowDown" ? step : 0;
      // Alt + arrows resize from the bottom-right corner.
      edit(
        event.altKey
          ? resizeRect(
              selected,
              "se",
              [selected.x + selected.w + dx, selected.y + selected.h + dy],
              bounds,
            )
          : moveRect(selected, dx, dy, bounds),
      );
    }
  }

  // Plans opened again ask for fresh links to their photo and line art.
  $effect(() => {
    if (photoUrl || !photo) return;
    api<{ url: string; lines_url: string | null }>(
      `/admin/floor-plans/photos/${photo}`,
    )
      .then((result) => {
        photoUrl = result.url;
        linesUrl = result.lines_url;
      })
      .catch(() =>
        showToast("找不到這張平面圖的照片，可以直接編輯框。", "error"),
      );
  });
  // A saved plan learns the whole photo's size from the photo itself.
  $effect(() => {
    if (upload || !photoUrl) return;
    const image = new Image();
    image.onload = () =>
      (imageSize = [
        Math.max(image.naturalWidth, imageSize[0]),
        Math.max(image.naturalHeight, imageSize[1]),
      ]);
    image.src = photoUrl;
  });
  function startCrop(event: PointerEvent, corner: Corner) {
    if (event.button !== 0) return;
    event.stopPropagation();
    svg?.setPointerCapture(event.pointerId);
    drag = { mode: "crop", corner };
  }

  // ----- saving -----
  let busy = $state(false);
  let error = $state("");
  let leaving = $state(false);
  async function save() {
    error = "";
    if (!codes.length) return void (error = "請選擇這張平面圖屬於哪些系館。");
    if (!label.trim()) return void (error = "請填寫平面圖名稱。");
    busy = true;
    try {
      const saved = await api<FloorPlan>(`/admin/floor-plans/${planKey}`, {
        method: "PUT",
        body: json(
          bodyOf(
            { label: label.trim(), building_codes: codes, floor, photo },
            wholeRect(crop),
            boxes,
          ),
        ),
      });
      showToast(
        `已儲存「${saved.label}」，標示 ${saved.rooms.length} 間教室。`,
      );
      dirty = false;
      onsaved(saved);
    } catch (cause) {
      error =
        cause instanceof ApiError && cause.status === 409
          ? cause.message
          : message(cause);
    } finally {
      busy = false;
    }
  }
  // Every way out of the editor (取消, another admin tab) asks first.
  let then: () => void = () => {};
  export function leave(next: () => void) {
    if (!dirty) return next();
    then = next;
    leaving = true;
  }
  const cancel = () => leave(oncancel);
  // The browser's own ways out. Reload, closing the tab or another site
  // only allow the browser's dialog; back and in-app links get ours, then
  // carry on where they were going.
  beforeNavigate((navigation) => {
    if (!dirty) return;
    navigation.cancel();
    // Closing the tab has nowhere to go: the browser asks on its own.
    if (navigation.type === "leave" || !navigation.to) return;
    const { url } = navigation.to;
    leave(() => {
      if (navigation.type === "popstate") window.history.go(navigation.delta);
      else if (navigation.willUnload) location.assign(url);
      else void goto(url);
    });
  });

  const kindLabel = (kind: string) =>
    KINDS.find((item) => item.value === kind)?.label ?? kind;
  const tools = [
    { value: "select" as const, label: "選取・移動" },
    { value: "draw" as const, label: "畫框" },
    { value: "grab" as const, label: "點一下抓房間" },
    { value: "crop" as const, label: "裁切範圍" },
  ];
</script>

<section class="editor" aria-label="平面圖編輯">
  <div class="meta">
    <Select
      label="系館"
      options={buildings}
      bind:selectedValues={
        () => codes,
        (next) => {
          codes = next ?? [];
          dirty = true;
        }
      }
      placeholder="選擇系館（可複選）"
      searchable
    />
    <div class="floor" role="group" aria-labelledby="plan-floor-label">
      <span class="field-label" id="plan-floor-label">樓層</span>
      <div class="floor-control">
        <button
          type="button"
          aria-label="下一層"
          disabled={floor <= -20}
          onclick={() => {
            stepFloor(-1);
            dirty = true;
          }}>−</button
        >
        <output class="floor-value" aria-live="polite"
          >{floorLabel(floor)}</output
        >
        <button
          type="button"
          aria-label="上一層"
          disabled={floor >= 100}
          onclick={() => {
            stepFloor(1);
            dirty = true;
          }}>＋</button
        >
      </div>
    </div>
    <Field label="名稱">
      <input
        bind:value={label}
        maxlength="100"
        oninput={() => {
          labelEdited = true;
          dirty = true;
        }}
      />
    </Field>
  </div>
  <p class="note narrow">畫面較小時框不好拖曳，建議用電腦編輯。</p>
  {#if replaces}
    <p class="note alarm">
      這棟這層已經有平面圖「{replaces.label}」，儲存後會取代它。
    </p>
  {/if}
  {#if upload && !upload.sign_found}
    <p class="note alarm">
      沒找到告示牌的外框，照片沒有拉正。可以重拍：正對告示牌、整面入鏡、避開反光。
    </p>
  {/if}

  <div class="work">
    <div class="canvas">
      <div class="toolbar">
        <Segmented label="工具" options={tools} bind:value={tool} />
        {#if photo}
          <Segmented
            label="底圖"
            options={[
              { value: "photo" as const, label: "照片" },
              { value: "lines" as const, label: "線稿" },
              { value: "none" as const, label: "無" },
            ]}
            bind:value={underlay}
          />
        {/if}
        <Button size="sm" variant="ghost" disabled={!undoable} onclick={undo}
          >復原</Button
        >
        <div class="zoom" role="group" aria-label="縮放">
          <button
            type="button"
            aria-label="縮小"
            disabled={zoom <= 1.001}
            onclick={() => zoomBy(1 / 1.5)}>−</button
          >
          <output aria-live="polite">{Math.round(zoom * 100)}%</output>
          <button
            type="button"
            aria-label="放大"
            disabled={zoom >= MAX_ZOOM - 0.001}
            onclick={() => zoomBy(1.5)}>＋</button
          >
          <button
            type="button"
            class="fit"
            disabled={zoom <= 1.001}
            onclick={fitView}>符合畫面</button
          >
        </div>
      </div>
      <div
        class="stage tool-{tool}"
        class:busy={grabbing}
        bind:clientWidth={canvasWidth}
      >
        <!-- An application widget: it takes focus and handles its own keys. -->
        <!-- svelte-ignore a11y_no_noninteractive_tabindex, a11y_no_noninteractive_element_interactions -->
        <svg
          bind:this={svg}
          viewBox="{view.x} {view.y} {view.w} {view.h}"
          role="application"
          tabindex="0"
          aria-label="平面圖畫布：Tab 選框，方向鍵移動、Alt＋方向鍵調整大小、Delete 刪除、Ctrl＋Z 復原；＋／－縮放、0 符合畫面，按住空白鍵拖曳平移"
          class:panning={spaceDown || drag?.mode === "pan"}
          onkeydown={keydown}
          onkeyup={(event) => event.key === " " && (spaceDown = false)}
          onblur={() => (spaceDown = false)}
          onwheel={wheel}
          onpointerdown={startCanvas}
          onpointermove={moveCanvas}
          onpointerup={endCanvas}
          onpointercancel={() => (drag = null)}
        >
          <rect
            class="ground"
            x={bounds[0]}
            y={bounds[1]}
            width={bounds[2]}
            height={bounds[3]}
          />
          {#if underlayUrl}
            <image
              href={underlayUrl}
              x={bounds[0]}
              y={bounds[1]}
              width={bounds[2]}
              height={bounds[3]}
              opacity="0.75"
            />
          {/if}
          {#each boxes as box (box.key)}
            <g
              class="box {box.kind}"
              class:named={!!box.code}
              class:needs-code={box.kind === "room" && !box.code}
              class:selected={box.key === selectedKey}
              role="button"
              tabindex={tool === "select" ? 0 : -1}
              aria-label="{kindLabel(box.kind)} {box.code ||
                box.label ||
                '未命名'}"
              aria-pressed={box.key === selectedKey}
              onfocus={() => (selectedKey = box.key)}
              onpointerdown={(event) => startBox(event, box)}
            >
              <rect
                x={box.x}
                y={box.y}
                width={box.w}
                height={box.h}
                stroke-width={unit * (box.key === selectedKey ? 3 : 2)}
              />
              {#if box.label || box.code}
                <text
                  x={box.x + box.w / 2}
                  y={box.y + box.h / 2}
                  font-size={Math.min(unit * 14, box.h * 0.4)}
                  stroke-width={unit * 3}>{box.label || box.code}</text
                >
              {/if}
            </g>
          {/each}
          {#if selected && tool === "select"}
            {#each [["nw", selected.x, selected.y], ["ne", selected.x + selected.w, selected.y], ["se", selected.x + selected.w, selected.y + selected.h], ["sw", selected.x, selected.y + selected.h]] as [corner, cx, cy] (corner)}
              <!-- Keyboard: Alt + arrows resize the selected box. -->
              <!-- svelte-ignore a11y_no_static_element_interactions -->
              <rect
                class="handle {corner}"
                x={Number(cx) - unit * 6}
                y={Number(cy) - unit * 6}
                width={unit * 12}
                height={unit * 12}
                stroke-width={unit * 2}
                onpointerdown={(event) =>
                  startCorner(event, selected, corner as Corner)}
              />
            {/each}
          {/if}
          <!-- Outside the crop is left off the homepage: dim it. -->
          <path
            class="outside"
            fill-rule="evenodd"
            d="M0 0H{bounds[2]}V{bounds[3]}H0Z M{crop.x} {crop.y}h{crop.w}v{crop.h}h{-crop.w}Z"
          />
          <rect
            class="crop"
            class:active={tool === "crop"}
            x={crop.x}
            y={crop.y}
            width={crop.w}
            height={crop.h}
            stroke-width={unit * 2}
          />
          {#if tool === "crop"}
            {#each [["nw", crop.x, crop.y], ["ne", crop.x + crop.w, crop.y], ["se", crop.x + crop.w, crop.y + crop.h], ["sw", crop.x, crop.y + crop.h]] as [corner, cx, cy] (corner)}
              <!-- svelte-ignore a11y_no_static_element_interactions -->
              <rect
                class="handle {corner}"
                x={Number(cx) - unit * 7}
                y={Number(cy) - unit * 7}
                width={unit * 14}
                height={unit * 14}
                stroke-width={unit * 2}
                onpointerdown={(event) => startCrop(event, corner as Corner)}
              />
            {/each}
          {/if}
          {#if drag?.mode === "draw"}
            {@const rect = spanRect(drag.from, drag.to, bounds)}
            <rect
              class="drawing"
              x={rect.x}
              y={rect.y}
              width={rect.w}
              height={rect.h}
              stroke-width={unit * 2}
            />
          {/if}
        </svg>
      </div>
      <p class="note">
        滾輪或右上角按鈕縮放；拖曳空白處平移（畫框、抓房間時按住空白鍵或用滑鼠中鍵拖）。
      </p>
      <p class="note">
        {#if tool === "crop"}
          首頁只顯示框內的範圍：拖曳框內移動，拖四個角調整。把圖例、標題欄留在外面。
        {:else if tool === "draw"}
          在圖上拖曳畫出一個框。
        {:else if tool === "grab"}
          {photo
            ? "點房間裡面，自動框出牆圍起來的範圍。"
            : "這張平面圖沒有照片，無法自動抓房間。"}
        {:else}
          點框選取，拖曳移動，拖四個角調整大小。
        {/if}
      </p>
    </div>

    <aside class="inspector">
      {#if selected}
        <h3>
          {kindLabel(selected.kind)}{selected.code ? `・${selected.code}` : ""}
        </h3>
        <Select
          label="種類"
          options={KINDS}
          value={selected.kind}
          onchange={(kind) =>
            edit(holdsRoom(kind) ? { kind } : { kind, code: "" })}
        />
        {#if holdsRoom(selected.kind)}
          <Select
            label="對應教室"
            options={codeOptions(selected.code)}
            value={selected.code}
            searchable
            emptyText={codes.length ? "這些系館沒有其他教室" : "請先選擇系館"}
            onchange={(code) => edit({ code })}
          />
        {/if}
        <Field label="圖上文字">
          <input
            value={selected.label}
            maxlength="40"
            onchange={(event) => edit({ label: event.currentTarget.value })}
          />
        </Field>
        <div class="actions">
          <Button
            size="sm"
            variant="danger"
            onclick={() => remove(selected.key)}>刪除這個框</Button
          >
        </div>
      {:else}
        <h3>{boxes.length} 個框</h3>
        <p class="count">
          已對應 <b>{placed.size}</b> 間教室{#if unnamed}・<span class="alarm"
              >{unnamed} 個教室框還沒對應</span
            >{/if}
        </p>
        <Hint>
          自動框出的只是草稿：請刪掉多的、補上漏的（廁所、大廳常需手動），再逐一選擇對應的教室代碼。沒對應代碼的教室框、和種類設成「不開放借用」的框，首頁會顯示成灰色的不開放借用空間；走廊、樓梯等直接看底圖線稿，不必框。
        </Hint>
      {/if}
    </aside>
  </div>

  <footer>
    {#if error}<p class="note alarm" role="alert">{error}</p>{/if}
    <span class="spacer"></span>
    <Button variant="ghost" disabled={busy} onclick={cancel}>取消</Button>
    <Button variant="board" disabled={busy} onclick={save}
      >{busy ? "儲存中…" : "儲存平面圖"}</Button
    >
  </footer>
</section>

<ConfirmModal
  bind:open={leaving}
  title="放棄未儲存的變更？"
  confirmLabel="放棄變更"
  confirmVariant="danger"
  cancelLabel="繼續編輯"
  onconfirm={() => {
    leaving = false;
    dirty = false;
    then();
  }}
/>

<style>
  .editor {
    display: grid;
    gap: 16px;
  }
  .meta {
    display: grid;
    grid-template-columns: minmax(0, 1.2fr) auto minmax(0, 1.4fr);
    gap: 8px 16px;
    align-items: start;
  }
  .floor {
    display: flex;
    flex-direction: column;
    gap: 6px;
    font-size: 16px;
    line-height: 1.5;
  }
  .floor-control {
    display: inline-flex;
    gap: 6px;
  }
  .floor-value {
    display: grid;
    place-items: center;
    width: 72px;
    height: var(--control-height);
    border-bottom: 3px solid var(--board);
    background: var(--sand);
    font-family: var(--font-figure);
    font-size: 24px;
    font-weight: 700;
  }
  .floor-control button {
    width: var(--control-height);
    min-height: var(--control-height);
    border: 2px solid var(--board);
    background: var(--paper);
    color: var(--board);
    font-size: 22px;
    font-weight: 700;
    cursor: pointer;
  }
  .floor-control button:hover:not(:disabled) {
    background: var(--gold-pale);
  }
  .floor-control button:focus-visible {
    outline: 3px solid var(--gold-line);
    outline-offset: 2px;
  }
  .floor-control button:disabled {
    border-style: dashed;
    color: var(--text-muted);
    cursor: not-allowed;
  }
  .work {
    display: grid;
    grid-template-columns: minmax(0, 1fr) 280px;
    gap: 16px;
    align-items: start;
  }
  .canvas {
    display: grid;
    gap: 8px;
  }
  .toolbar {
    display: flex;
    flex-wrap: wrap;
    gap: 8px 16px;
    align-items: center;
  }
  .toggle {
    display: inline-flex;
    gap: 6px;
    align-items: center;
    font-size: 14px;
  }
  .stage {
    border: var(--border) solid var(--board);
    background: var(--paper);
    touch-action: none;
    user-select: none;
  }
  .stage:focus-visible {
    outline: 3px solid var(--gold-line);
    outline-offset: 2px;
  }
  .stage.tool-draw svg,
  .stage.tool-grab svg {
    cursor: crosshair;
  }
  .stage.busy svg {
    cursor: progress;
  }
  .stage svg.panning,
  .stage.tool-select svg {
    cursor: grab;
  }
  .stage svg.panning:active {
    cursor: grabbing;
  }
  .zoom {
    display: inline-flex;
    align-items: stretch;
    margin-left: auto;
    border: var(--border) solid var(--board);
    background: var(--paper);
  }
  .zoom button {
    min-width: 36px;
    min-height: 34px;
    border: 0;
    background: none;
    color: var(--board);
    font-size: 18px;
    font-weight: 700;
    cursor: pointer;
  }
  .zoom button.fit {
    padding: 0 10px;
    border-left: var(--border) solid var(--board);
    font-size: 14px;
  }
  .zoom button:hover:not(:disabled) {
    background: var(--gold-pale);
  }
  .zoom button:focus-visible {
    outline: 3px solid var(--gold-line);
    outline-offset: -3px;
  }
  .zoom button:disabled {
    color: var(--text-muted);
    cursor: not-allowed;
  }
  .zoom output {
    display: grid;
    place-items: center;
    min-width: 52px;
    font-family: var(--font-figure);
    font-size: 16px;
    font-weight: 700;
  }
  svg {
    display: block;
    width: 100%;
    height: auto;
  }
  .ground {
    fill: var(--sand);
  }
  .box rect {
    fill: var(--paper);
    fill-opacity: 0.35;
    stroke: var(--board);
  }
  .tool-select .box {
    cursor: move;
  }
  .tool-draw .box,
  .tool-grab .box,
  .tool-crop .box {
    pointer-events: none;
  }
  .box:focus {
    outline: none;
  }
  .box.needs-code rect {
    stroke: var(--gold-line);
    stroke-dasharray: 6 4;
  }
  .box.named rect {
    fill: var(--lamp-ok-halo);
    fill-opacity: 0.55;
  }
  .box.closed rect {
    fill: var(--line-strong);
  }
  .box.corridor rect {
    fill: var(--sand-deep);
  }
  .box.stair rect,
  .box.elev rect {
    fill: var(--line);
  }
  .box.wc rect {
    fill: var(--lamp-use-halo);
  }
  .box.entry rect {
    fill: var(--gold-pale);
  }
  .box.selected rect {
    stroke: var(--gold-line);
    stroke-dasharray: none;
    fill-opacity: 0.6;
  }
  .box text {
    fill: var(--board);
    stroke: var(--paper);
    paint-order: stroke;
    font-family: var(--font-figure);
    font-weight: 700;
    text-anchor: middle;
    dominant-baseline: central;
    pointer-events: none;
  }
  .handle {
    fill: var(--gold);
    stroke: var(--board);
    cursor: nwse-resize;
  }
  .handle.ne,
  .handle.sw {
    cursor: nesw-resize;
  }
  .outside {
    fill: var(--sand);
    fill-opacity: 0.72;
    pointer-events: none;
  }
  .crop {
    fill: none;
    stroke: var(--board);
    stroke-dasharray: 10 6;
    pointer-events: none;
  }
  .crop.active {
    stroke: var(--gold-line);
  }
  .tool-crop svg {
    cursor: move;
  }
  .drawing {
    fill: var(--gold-pale);
    fill-opacity: 0.5;
    stroke: var(--gold-line);
    stroke-dasharray: 6 4;
  }
  .inspector {
    display: grid;
    gap: 12px;
    padding: 16px;
    border: var(--border) solid var(--board);
    background: var(--paper);
  }
  .inspector h3 {
    margin: 0;
    font-size: 18px;
  }
  .count {
    margin: 0;
  }
  .actions {
    display: flex;
    justify-content: flex-end;
  }
  footer {
    display: flex;
    flex-wrap: wrap;
    gap: 8px;
    align-items: center;
  }
  .spacer {
    flex: 1;
  }
  .note {
    margin: 0;
    color: var(--text-muted);
    font-size: 13px;
  }
  .alarm {
    color: var(--danger);
  }
  .narrow {
    display: none;
  }
  @media (max-width: 640px) {
    .narrow {
      display: block;
    }
  }
  @media (max-width: 960px) {
    .meta,
    .work {
      grid-template-columns: minmax(0, 1fr);
    }
  }
</style>
