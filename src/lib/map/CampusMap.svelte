<script lang="ts">
  import { onMount, tick, untrack } from "svelte";
  import { SvelteSet } from "svelte/reactivity";
  import { cubicOut } from "svelte/easing";
  import type { Room } from "#lib/types.ts";
  import Icon from "#lib/components/Icon.svelte";
  import Button from "#lib/ui/Button.svelte";
  import { watchMap, type MapState } from "#lib/map-loader.ts";
  import { hideTip, showTip } from "#lib/ui/tip.ts";
  import {
    boxOf,
    type CampusData,
    centroid,
    clampView,
    fitInset,
    fitView,
    floorLabel,
    type FloorPlan,
    labelSize,
    lookText,
    mergeBadges,
    placeOf,
    plansOf,
    refOfRoom,
    roomLook,
    type RoomLook,
    roomNumber,
    scaleLength,
    type View,
    zoomView,
    zoomWithin,
  } from "./campus";
  import { loadCampus, loadPlans } from "./data";
  import { holdsRoom, rectOf } from "./planEditor";

  // Overlay sizes (px), kept in step with the CSS below.
  const CONTROL_W = 38; // zoom buttons and compass, border included
  const FLOOR_BUTTON_W = CONTROL_W; // the closed floor picker
  const ZOOM_H = 3 * 34 + 2 * 2 + 2 * 2; // three buttons, rules, border

  // The campus map and, for buildings with a traced plan, the floor plan.
  // Search page: results light up, the rest greys out; clicking a building
  // picks it as the 系館 filter. Room page: just that room, marked.
  let {
    rooms,
    results = null,
    pending = new Set<string>(),
    marked = "",
    building = "",
    floor = null,
    onbuilding,
    onmark,
    stale = false,
    onjump,
  }: {
    /** Every room known (the catalogue): names and floors come from here. */
    rooms: Room[];
    /** Rooms matching the search; null on a room's own page. */
    results?: Room[] | null;
    /** Ids of rooms with a pending request in the searched window. */
    pending?: Set<string>;
    /** Code of the room to point at. */
    marked?: string;
    /** Map code of the building picked as filter. */
    building?: string;
    /** Floor picked as filter: its plan opens if the building has one. */
    floor?: number | null;
    onbuilding?: (ref: string | null) => void;
    onmark?: (code: string | null) => void;
    /** The searched window has started: what the map shows is out of date. */
    stale?: boolean;
    /** Search the next window that can still be booked. */
    onjump?: () => void;
  } = $props();
  // Out of date: nothing under the cover can be reached, by mouse or keys.
  // (SVG has no typed inert attribute, so it is set here.)
  $effect(() => {
    svg?.toggleAttribute("inert", stale);
  });

  let campus = $state<CampusData>();
  let plans = $state<FloorPlan[]>([]);
  let mapState = $state<MapState>("loading");
  let planId = $state<string | null>(null);
  let frameW = $state(0);
  let frameH = $state(0);
  let view = $state<View>({ x: 0, y: 0, w: 1, h: 1 });
  let svg = $state<SVGSVGElement>();
  const uid = `map-${Math.random().toString(36).slice(2, 8)}`;

  onMount(() => {
    const watcher = watchMap((next) => (mapState = next));
    // The plans may come later (or never); the campus alone is enough.
    void loadPlans().then((items) => (plans = items));
    loadCampus().then(
      (data) => {
        campus = data;
        watcher.loaded();
      },
      () => watcher.failed(),
    );
    return () => watcher.dispose();
  });

  const refs = $derived(
    new Set(
      (campus?.buildings ?? [])
        .map((item) => item.ref)
        .filter((ref): ref is string => !!ref),
    ),
  );
  const names = $derived(
    new Map(
      (campus?.buildings ?? [])
        .filter((item) => item.ref)
        .map((item) => [item.ref!, item.name ?? item.ref!]),
    ),
  );
  const byCode = $derived(
    new Map(rooms.map((room) => [room.code.toUpperCase(), room])),
  );
  // The search answer carries availability; the catalogue does not.
  const inResults = $derived(
    results ? new Map(results.map((room) => [room.id, room])) : null,
  );
  // Rooms free in the searched window, per building: the badges.
  const freeCount = $derived.by(() => {
    const counts = new Map<string, number>();
    for (const room of results ?? []) {
      if (!room.active || room.available === false) continue;
      const ref = refOfRoom(room.code, refs);
      if (ref) counts.set(ref, (counts.get(ref) ?? 0) + 1);
    }
    return counts;
  });
  const plan = $derived(plans.find((item) => item.id === planId));
  // A plan shows once its line art is in: rooms drawn first would float on
  // blank paper until the picture caught up.
  const readyLines = new SvelteSet<string>();
  $effect(() => {
    const url = plan?.lines;
    if (!url || readyLines.has(url)) return;
    const image = new Image();
    const done = () => readyLines.add(url);
    image.onload = done;
    image.onerror = done; // no picture: the rooms alone, as with none
    image.src = url;
  });
  const planReady = $derived(!plan?.lines || readyLines.has(plan.lines));
  const markedRoom = $derived(
    marked ? byCode.get(marked.toUpperCase()) : undefined,
  );
  const markedRef = $derived(marked ? refOfRoom(marked, refs) : undefined);
  const markedPlace = $derived(marked ? placeOf(plans, marked) : undefined);

  // Drawing scale: map units per screen pixel.
  const k = $derived(frameW ? view.w / frameW : 1);
  // One badge per building, merged where they would overlap at this zoom.
  const badges = $derived(
    mergeBadges(
      (campus?.buildings ?? []).flatMap((item) =>
        item.ref && !item.out && freeCount.get(item.ref)
          ? [
              {
                x: item.box[0] + item.box[2] / 2,
                y: item.box[1] + item.box[3] / 2,
                count: freeCount.get(item.ref)!,
                refs: [item.ref],
              },
            ]
          : [],
      ),
      k,
    ),
  );
  // A plan is fitted into what the overlays leave free (px): floor buttons
  // bottom left, zoom buttons right, the note on top. That fit is also as far
  // out as a plan zooms.
  // Overlays: the note on top, and along the bottom the floor picker (left)
  // and zoom buttons (right). The plan goes above that bottom row, or
  // between its ends, whichever shows it larger.
  function planInsets(box = plan?.view_box) {
    const side = 10 + CONTROL_W + 10;
    const between = {
      left: planFloors.length > 1 ? 10 + FLOOR_BUTTON_W + 10 : side,
      right: side,
      top: 46,
      bottom: 10,
    };
    if (!box || !frameW || !frameH) return between;
    const above = { left: 10, right: 10, top: 46, bottom: 10 + ZOOM_H + 10 };
    const width = (insets: typeof between) =>
      fitInset(box, frameW, frameH, insets).w;
    return width(between) <= width(above) ? between : above;
  }

  // Floor picker: closed to one button; opens upward like a menu and
  // closes on a pick, a press anywhere else, or Escape.
  let floorsOpen = $state(false);
  let floorPick = $state<HTMLElement>();
  let floorList = $state<HTMLElement>();
  $effect(() => {
    if (!floorsOpen) return;
    const away = (event: PointerEvent) => {
      if (!floorPick?.contains(event.target as Node)) floorsOpen = false;
    };
    const key = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      floorsOpen = false;
      // Back to the button that opened it, for keyboard users.
      floorPick?.querySelector<HTMLElement>(".floor-toggle")?.focus();
    };
    window.addEventListener("pointerdown", away, true);
    window.addEventListener("keydown", key);
    return () => {
      window.removeEventListener("pointerdown", away, true);
      window.removeEventListener("keydown", key);
    };
  });
  // Grows up out of the button and shrinks back into it.
  function floorsGrow(_node: Element) {
    const still = matchMedia("(prefers-reduced-motion: reduce)").matches;
    return {
      duration: still ? 0 : 180,
      easing: cubicOut,
      css: (t: number) => `opacity: ${t}; transform: scaleY(${0.6 + 0.4 * t})`,
    };
  }
  // A list too long for the map scrolls without a scrollbar: ▲ / ▼ rows,
  // in the board's colours, say there is more and step through it.
  let floorsMore = $state({ any: false, up: false, down: false });
  function measureFloors() {
    const list = floorList;
    if (!list) return;
    const end = list.scrollHeight - list.clientHeight;
    floorsMore = {
      any: end > 1,
      up: list.scrollTop > 1,
      down: list.scrollTop < end - 1,
    };
  }
  // Open with the current floor in sight: once the ▲ / ▼ rows are in, as
  // they take height from the list (all before the list is painted).
  async function fitFloors() {
    const list = floorList;
    if (!list) return;
    if (!floorsMore.any && list.scrollHeight - list.clientHeight > 1) {
      floorsMore = { ...floorsMore, any: true };
      await tick();
    }
    const current = list.querySelector<HTMLElement>('[aria-pressed="true"]');
    if (current)
      list.scrollTop = Math.max(
        0,
        current.offsetTop + current.offsetHeight + 3 - list.clientHeight,
      );
    measureFloors();
  }
  $effect(() => {
    if (floorList) untrack(() => void fitFloors());
  });
  // A resized map: the list may now fit, or no longer.
  $effect(() => {
    void frameH;
    if (floorList) requestAnimationFrame(measureFloors);
  });
  function stepFloors(direction: 1 | -1) {
    floorList?.scrollBy({
      top: direction * floorList.clientHeight * 0.75,
      behavior: matchMedia("(prefers-reduced-motion: reduce)").matches
        ? "auto"
        : "smooth",
    });
  }
  function pickFloor(id: string) {
    floorsOpen = false;
    openPlan(id);
  }

  const bounds = $derived.by((): View => {
    if (plan && frameW && frameH)
      return fitInset(plan.view_box, frameW, frameH, planInsets(), 0.02);
    const box = plan?.view_box ?? campus?.view_box ?? [0, 0, 1, 1];
    return { x: box[0], y: box[1], w: box[2], h: box[3] };
  });
  const scale = $derived(
    plan ? null : scaleLength(k, Math.min(96, frameW / 4)),
  );

  // ---- view: fit, clamp, glide ----
  let glideFrame = 0;
  const aspect = () => (frameW ? frameH / frameW : 0.75);
  const minWidth = () => (plan ? bounds.w / 8 : 60);
  const maxWidth = $derived(Math.max(bounds.w, bounds.h / aspect()));
  // At either limit its button does nothing, so it says so.
  const canZoomIn = $derived(view.w > minWidth() * 1.001);
  const canZoomOut = $derived(view.w < maxWidth * 0.999);
  function zoomAt(factor: number, fx: number, fy: number, glide = false) {
    const next = zoomWithin(view, bounds, minWidth(), factor, fx, fy);
    if (next !== view) setView(next, glide);
  }
  function setView(next: View, glide = false) {
    if (!frameW || !frameH) return;
    const target = clampView(
      { ...next, h: next.w * (frameH / frameW) },
      bounds,
      minWidth(),
    );
    cancelAnimationFrame(glideFrame);
    if (!glide || matchMedia("(prefers-reduced-motion: reduce)").matches) {
      view = target;
      return;
    }
    const from = { ...view };
    const started = performance.now();
    const step = (time: number) => {
      const t = Math.min(1, (time - started) / 260);
      const e = 1 - (1 - t) ** 3;
      view = {
        x: from.x + (target.x - from.x) * e,
        y: from.y + (target.y - from.y) * e,
        w: from.w + (target.w - from.w) * e,
        h: from.h + (target.h - from.h) * e,
      };
      if (t < 1) glideFrame = requestAnimationFrame(step);
    };
    glideFrame = requestAnimationFrame(step);
  }
  function showAll(glide = false) {
    if (plan) setView({ ...bounds }, glide);
    else if (campus) setView(fitView(campus.view_box, aspect(), 0), glide);
  }
  function focusBox(box: [number, number, number, number], glide = true) {
    const next = plan
      ? fitInset(box, frameW, frameH, planInsets(plan.view_box), 1.2)
      : fitView(box, aspect(), 1.6);
    // Enough around it to see where it is: ~250 m of campus, or 60% of a plan.
    const least = plan ? plan.view_box[2] * 0.6 : 250;
    if (next.w < least)
      setView(zoomView(next, least / next.w, 0.5, 0.5), glide);
    else setView(next, glide);
  }
  /** First view of the campus: the buildings that have rooms to book. */
  function home() {
    if (plan || !campus) return showAll();
    const boxes = campus.buildings
      .filter((item) => item.ref && !item.out && roomRefs.has(item.ref))
      .map((item) => item.box);
    if (!boxes.length) return showAll();
    const x = Math.min(...boxes.map((b) => b[0]));
    const y = Math.min(...boxes.map((b) => b[1]));
    const right = Math.max(...boxes.map((b) => b[0] + b[2]));
    const bottom = Math.max(...boxes.map((b) => b[1] + b[3]));
    setView(fitView([x, y, right - x, bottom - y], aspect(), 0.12));
  }
  const roomRefs = $derived(
    new Set(
      rooms.flatMap((room) => {
        const ref = refOfRoom(room.code, refs);
        return ref ? [ref] : [];
      }),
    ),
  );

  // Keep the picture when the frame changes size (sidebar, rotation).
  let sized = "";
  $effect(() => {
    if (!frameW || !frameH || !campus) return;
    const key = `${frameW}x${frameH}`;
    if (key === sized) return;
    const first = !sized;
    sized = key;
    untrack(() => (first ? home() : setView(view)));
  });

  // ---- what to show: the marked room, else the picked building ----
  $effect(() => {
    const code = marked;
    const place = markedPlace;
    const ref = markedRef;
    if (!campus || !frameW) return;
    untrack(() => {
      if (!code) {
        pointPending = false;
        hideTip();
        return;
      }
      if (place) {
        openPlan(place.plan.id, false);
        focusBox(boxOf(place.points), false);
      } else if (ref) {
        planId = null;
        const shape = campus!.buildings.find((item) => item.ref === ref);
        if (shape) focusBox(shape.box);
      }
      pointPending = true;
    });
  });
  // The tip points at the marked room once it is drawn: on a plan, that
  // waits for the line art.
  let pointPending = $state(false);
  $effect(() => {
    if (!pointPending || !planReady) return;
    untrack(() => {
      pointPending = false;
      void pointAtMarked();
    });
  });
  $effect(() => {
    const ref = building;
    const level = floor;
    const own = plansOf(plans, ref);
    if (!campus || !frameW) return;
    untrack(() => {
      if (marked) return;
      // Another building picked (or none): its plan, if any, is not this.
      if (plan && !(ref && plan.building_codes.includes(ref))) {
        const left = plan.building_codes[0];
        hideTip();
        floorsOpen = false;
        planId = null;
        if (!ref) {
          const shape = campus!.buildings.find((item) => item.ref === left);
          if (shape) focusBox(shape.box, false);
          return;
        }
      }
      if (!ref) return;
      // The picked floor's plan, if the building has one; else the building
      // on the campus (leaving a plan of another floor).
      const onFloor =
        level == null ? undefined : own.find((item) => item.floor === level);
      if (onFloor) {
        if (planId !== onFloor.id) openPlan(onFloor.id);
        return;
      }
      if (level != null && plan) {
        hideTip();
        floorsOpen = false;
        planId = null;
      }
      const shape = campus!.buildings.find((item) => item.ref === ref);
      if (!plan && shape) focusBox(shape.box);
    });
  });

  async function pointAtMarked() {
    await new Promise((done) => requestAnimationFrame(done));
    const target = svg?.querySelector<SVGElement>("[data-marked]");
    if (target) showTip(target, markedTip(), "info");
  }
  function markedTip() {
    const room = markedRoom;
    const place = markedPlace;
    const where = markedRef ? (names.get(markedRef) ?? markedRef) : "";
    const floor = room ? floorLabel(room.floor) : "";
    if (place) return `${marked}・${where} ${floor}`.trim();
    return `${marked} 在${where} ${floor}\n這層還沒有平面圖，請依門牌前往`;
  }

  function openPlan(id: string, fit = true) {
    hideTip();
    planId = id;
    if (fit && plan) setView({ ...bounds });
  }
  function backToCampus() {
    hideTip();
    floorsOpen = false;
    const ref =
      plan?.building_codes.find((code) => code === building) ??
      plan?.building_codes[0];
    planId = null;
    // Leaving the plan leaves the building too: the list goes back to all.
    if (building) onbuilding?.(null);
    const shape = campus?.buildings.find((item) => item.ref === ref);
    if (shape) focusBox(shape.box, false);
    else showAll();
  }

  // ---- campus buildings ----
  const clickable = (ref: string | null): ref is string => !!ref;
  function buildingTip(ref: string) {
    const name = names.get(ref) ?? ref;
    const hasPlan = plansOf(plans, ref).length > 0;
    // The marked room's building says where the room is, not how the
    // building's rooms stand: the same tip as when the room was marked.
    if (marked && markedRef === ref && !hasPlan)
      return markedTip() + (unmarks(ref) ? "\n點擊取消標示" : "");
    if (!results) return `${name} ${ref}`;
    const free = freeCount.get(ref) ?? 0;
    const act = hasPlan
      ? "點擊查看平面圖"
      : building === ref
        ? "點擊取消篩選"
        : "點擊篩選這棟";
    return `${name} ${ref}\n此時段 ${free} 間可借・${act}`;
  }
  // The marked room's building, with no plan to open: a click takes the
  // mark off (the room is shown by its building), not the filter.
  const unmarks = (ref: string) =>
    !!marked && !!onmark && markedRef === ref && !plansOf(plans, ref).length;
  function pickBuilding(ref: string, target: SVGElement) {
    if (dragged) return;
    if (unmarks(ref)) {
      onmark?.(null);
      hideTip(target);
      return;
    }
    const own = plansOf(plans, ref);
    // A building with a plan opens it (and stays picked as the filter).
    if (own.length) {
      if (building !== ref) onbuilding?.(ref);
      const floor =
        own.find((item) => item.rooms.some((r) => r.code === marked)) ??
        own.find((item) => item.floor >= 1) ??
        own[0];
      openPlan(floor.id);
      return;
    }
    onbuilding?.(building === ref ? null : ref);
    showTip(target, buildingTip(ref), "info");
  }

  // ---- floor plan ----
  const planFloors = $derived.by(() => {
    if (!plan) return [];
    const floors = new Map<number, string | null>();
    for (const room of rooms) {
      const ref = refOfRoom(room.code, plan.building_codes);
      const floor = Number(room.floor);
      if (ref && Number.isFinite(floor)) floors.set(floor, null);
    }
    for (const code of plan.building_codes)
      for (const item of plansOf(plans, code)) floors.set(item.floor, item.id);
    return [...floors]
      .sort((a, b) => b[0] - a[0])
      .map(([floor, id]) => ({ floor, id }));
  });
  type Drawn = {
    code: string;
    number: string;
    points: string;
    look: RoomLook | "plain";
    marked: boolean;
    room?: Room;
    lamp: [number, number];
    label: [number, number];
    /** The number's font size, fitted to the room. */
    size: number;
  };
  const drawn = $derived.by((): Drawn[] => {
    if (!plan) return [];
    return plan.rooms.map(({ code, points }) => {
      const room = byCode.get(code);
      const ref = refOfRoom(code, plan.building_codes) ?? "";
      const [x, y, w, h] = boxOf(points);
      const number = roomNumber(code, ref);
      const look: Drawn["look"] = !inResults
        ? room
          ? "plain"
          : "none"
        : roomLook(
            (room && inResults.get(room.id)) ?? room,
            !!room && inResults.has(room.id),
            !!room && pending.has(room.id),
          );
      return {
        code,
        number,
        points: points.map((p) => p.join(",")).join(" "),
        look,
        marked: code === marked.toUpperCase(),
        room,
        lamp: [x + Math.min(w, h) * 0.18, y + h - Math.min(w, h) * 0.18],
        label: centroid(points),
        size: labelSize(number, w, h, planUnit * 15),
      };
    });
  });
  // Text and marks sized for the plan shown whole, so they grow on zoom.
  const planUnit = $derived(plan ? plan.view_box[2] / Math.max(frameW, 1) : 1);
  function roomTip(item: Drawn) {
    if (!item.room) return `${item.code}・${lookText.none}`;
    if (item.look === "plain") return item.code;
    return `${item.code}・${lookText[item.look as RoomLook]}`;
  }
  function pickRoom(item: Drawn, target: SVGElement) {
    if (dragged) return;
    if (!item.room) {
      showTip(target, roomTip(item), "info");
      return;
    }
    if (onmark) onmark(item.marked ? null : item.code);
    else showTip(target, roomTip(item), "info");
  }
  const kindClass = (kind: string) =>
    kind === "room" || kind === "space" ? "space" : kind;
  // Rooms not lent out: marked closed, or drawn without a room code.
  // Drawn over the line art, named on hover or tap.
  const closed = $derived.by(() => {
    if (!plan) return [];
    const placed = plan.rooms.map((room) => rectOf(room.points));
    return plan.shapes.filter(
      (shape) =>
        shape.kind === "closed" ||
        (holdsRoom(shape.kind) &&
          !placed.some(
            (rect) =>
              Math.abs(rect.x - shape.x) < 1 &&
              Math.abs(rect.y - shape.y) < 1 &&
              Math.abs(rect.w - shape.w) < 1 &&
              Math.abs(rect.h - shape.h) < 1,
          )),
    );
  });
  const closedTip = (label: string) =>
    `${label.trim() || "這個空間"}・不開放借用`;

  // ---- pan and zoom ----
  const pointers = new Map<number, { x: number; y: number }>();
  let dragged = $state(false);
  let downAt = { x: 0, y: 0 };
  let pinch = 0;
  function local(event: { clientX: number; clientY: number }) {
    const rect = svg!.getBoundingClientRect();
    return {
      fx: (event.clientX - rect.left) / rect.width,
      fy: (event.clientY - rect.top) / rect.height,
    };
  }
  function down(event: PointerEvent) {
    if (event.button !== 0) return;
    pointers.set(event.pointerId, { x: event.clientX, y: event.clientY });
    if (pointers.size === 1) {
      dragged = false;
      downAt = { x: event.clientX, y: event.clientY };
    }
    if (pointers.size === 2) pinch = spread();
  }
  function spread() {
    const [a, b] = [...pointers.values()];
    return Math.hypot(a.x - b.x, a.y - b.y);
  }
  function move(event: PointerEvent) {
    const last = pointers.get(event.pointerId);
    if (!last) return;
    const dx = event.clientX - last.x;
    const dy = event.clientY - last.y;
    pointers.set(event.pointerId, { x: event.clientX, y: event.clientY });
    if (
      !dragged &&
      Math.hypot(event.clientX - downAt.x, event.clientY - downAt.y) > 5
    ) {
      dragged = true;
      svg?.setPointerCapture(event.pointerId);
      hideTip();
    }
    if (!dragged) return;
    if (pointers.size === 2) {
      const now = spread();
      if (pinch && now) {
        const { fx, fy } = local(event);
        zoomAt(pinch / now, fx, fy);
      }
      pinch = now;
      return;
    }
    setView({ ...view, x: view.x - dx * k, y: view.y - dy * k });
  }
  function up(event: PointerEvent) {
    pointers.delete(event.pointerId);
    pinch = 0;
    // The click that ends a drag must not pick what is under the pointer.
    if (dragged) setTimeout(() => (dragged = false));
  }
  function wheel(event: WheelEvent) {
    event.preventDefault();
    const { fx, fy } = local(event);
    zoomAt(Math.exp(event.deltaY * 0.0015), fx, fy);
  }
  function zoomBy(factor: number) {
    zoomAt(factor, 0.5, 0.5, true);
  }
  function keyPick(event: KeyboardEvent, act: () => void) {
    if (event.key === "Enter" || event.key === " ") {
      event.preventDefault();
      act();
    }
  }
  const outline = (box: number[]) => box.join(" ");
</script>

<div class="campus-map">
  <div class="bar">
    {#if plan}
      <button class="back" type="button" onclick={backToCampus}
        ><Icon name="back" size={16} weight={2.4} />校園</button
      >
      <strong>{plan.label}</strong>
    {:else}
      <strong>校園地圖</strong>
      <span class="hint">拖曳移動・滾輪或兩指縮放</span>
    {/if}
  </div>

  <div
    class="frame"
    bind:clientWidth={frameW}
    bind:clientHeight={frameH}
    aria-busy={mapState === "loading"}
  >
    {#if mapState === "fallback"}
      <div class="fallback" role="status">
        <Icon name="location" size={26} />
        <strong>地圖暫時無法載入</strong>
        <p>請依教室門牌與下方文字位置前往。</p>
      </div>
    {:else if campus}
      <svg
        bind:this={svg}
        class:dragging={dragged}
        viewBox="{view.x} {view.y} {view.w} {view.h}"
        role="application"
        aria-label={plan ? `${plan.label}平面圖` : "海大校園地圖"}
        onpointerdown={down}
        onpointermove={move}
        onpointerup={up}
        onpointercancel={up}
        onwheel={wheel}
      >
        <defs>
          <pattern
            id="{uid}-busy"
            width={planUnit * 10}
            height={planUnit * 10}
            patternUnits="userSpaceOnUse"
            patternTransform="rotate(45)"
          >
            <rect
              width={planUnit * 10}
              height={planUnit * 10}
              class="hatch-bg"
            />
            <rect
              width={planUnit * 3.5}
              height={planUnit * 10}
              class="hatch-busy"
            />
          </pattern>
          <pattern
            id="{uid}-wait"
            width={planUnit * 10}
            height={planUnit * 10}
            patternUnits="userSpaceOnUse"
            patternTransform="rotate(45)"
          >
            <rect
              width={planUnit * 10}
              height={planUnit * 10}
              class="hatch-bg"
            />
            <rect
              width={planUnit * 3.5}
              height={planUnit * 10}
              class="hatch-wait"
            />
          </pattern>
        </defs>

        {#if plan}
          <rect
            class="plan-ground"
            class:lined={!!plan.lines}
            x={plan.view_box[0]}
            y={plan.view_box[1]}
            width={plan.view_box[2]}
            height={plan.view_box[3]}
          />
          {#if planReady}
            {#if plan.lines}
              <!-- The traced sign itself: corridors, stairs and doors as drawn;
                 the rooms on top hide its printed numbers. -->
              <image
                class="plan-lines"
                href={plan.lines}
                x={plan.view_box[0]}
                y={plan.view_box[1]}
                width={plan.view_box[2]}
                height={plan.view_box[3]}
                preserveAspectRatio="none"
              />
            {:else}
              {#each plan.shapes.filter((shape) => !closed.includes(shape)) as shape, index (index)}
                <rect
                  class="base {kindClass(shape.kind)}"
                  x={shape.x}
                  y={shape.y}
                  width={shape.w}
                  height={shape.h}
                  stroke-width={planUnit * 1.5}
                />
                {#if shape.label && shape.kind !== "room"}
                  <text
                    class="base-label"
                    x={shape.x + shape.w / 2}
                    y={shape.y + shape.h / 2}
                    font-size={labelSize(
                      shape.label,
                      shape.w,
                      shape.h,
                      planUnit * 9,
                    )}>{shape.label}</text
                  >
                {/if}
              {/each}
            {/if}
            {#each closed as shape, index (index)}
              <g
                class="closed"
                role="button"
                tabindex="0"
                aria-label={closedTip(shape.label)}
                onpointerenter={(event) =>
                  !dragged &&
                  showTip(event.currentTarget, closedTip(shape.label), "info")}
                onpointerleave={(event) => hideTip(event.currentTarget, "info")}
                onfocus={(event) =>
                  showTip(event.currentTarget, closedTip(shape.label), "info")}
                onblur={(event) => hideTip(event.currentTarget, "info")}
                onkeydown={(event) =>
                  keyPick(event, () =>
                    showTip(
                      event.currentTarget,
                      closedTip(shape.label),
                      "info",
                    ),
                  )}
                onclick={(event) =>
                  !dragged &&
                  showTip(event.currentTarget, closedTip(shape.label), "info")}
              >
                <rect
                  x={shape.x}
                  y={shape.y}
                  width={shape.w}
                  height={shape.h}
                  stroke-width={planUnit * 1.5}
                />
                {#if shape.label}
                  <text
                    x={shape.x + shape.w / 2}
                    y={shape.y + shape.h / 2}
                    font-size={labelSize(
                      shape.label,
                      shape.w,
                      shape.h,
                      planUnit * 9,
                    )}>{shape.label}</text
                  >
                {/if}
              </g>
            {/each}
            {#each drawn as item (item.code)}
              <g
                class="room look-{item.look}"
                class:marked={item.marked}
                role="button"
                tabindex="0"
                aria-label={roomTip(item)}
                data-marked={item.marked ? "" : undefined}
                onclick={(event) => pickRoom(item, event.currentTarget)}
                onkeydown={(event) =>
                  keyPick(event, () => pickRoom(item, event.currentTarget))}
                onpointerenter={(event) =>
                  !dragged &&
                  !item.marked &&
                  showTip(event.currentTarget, roomTip(item), "info")}
                onpointerleave={(event) =>
                  !item.marked && hideTip(event.currentTarget, "info")}
              >
                <polygon
                  points={item.points}
                  style:fill={item.marked
                    ? undefined
                    : item.look === "busy"
                      ? `url(#${uid}-busy)`
                      : item.look === "wait"
                        ? `url(#${uid}-wait)`
                        : undefined}
                  stroke-width={planUnit * (item.marked ? 4 : 2.5)}
                />
                <text
                  class="number"
                  x={item.label[0]}
                  y={item.label[1]}
                  stroke-width={item.size * (4 / 15)}
                  font-size={item.size}>{item.number}</text
                >
                {#if item.look !== "none" && item.look !== "plain"}
                  <circle
                    class="lamp"
                    cx={item.lamp[0]}
                    cy={item.lamp[1]}
                    r={planUnit * 5}
                    stroke-width={planUnit * 1.6}
                  />
                {/if}
              </g>
            {/each}
            {#each drawn.filter((item) => item.marked) as item (item.code)}
              <g
                class="pin"
                transform="translate({item.label[0]} {item.label[1] -
                  planUnit * 11}) scale({planUnit})"
              >
                <path
                  d="M0 0C-9-12-12-17-12-23a12 12 0 1 1 24 0c0 6-3 11-12 23z"
                />
                <circle cx="0" cy="-23" r="4.5" />
              </g>
            {/each}
          {/if}
        {:else}
          {#each campus.sea as d, index (index)}<path class="sea" {d} />{/each}
          {#each campus.pitches as d, index (index)}<path
              class="pitch"
              {d}
            />{/each}
          <g class="roads">
            {#each campus.roads as [d, width], index (index)}<path
                {d}
                stroke-width={width + 2}
              />{/each}
          </g>
          {#each campus.buildings as item, index (item.ref ?? `o${index}`)}
            {#if item.out || !clickable(item.ref)}
              <path class="bld other" d={item.d} />
            {:else}
              {@const ref = item.ref}
              <path
                class="bld"
                class:picked={ref === building ||
                  (!building && ref === markedRef)}
                class:has-plan={plansOf(plans, ref).length > 0}
                class:dim={!!building && ref !== building}
                d={item.d}
                stroke-width={k * 1.5}
                role="button"
                tabindex={freeCount.has(ref) || ref === markedRef ? 0 : -1}
                aria-label={buildingTip(ref)}
                data-marked={!markedPlace && ref === markedRef ? "" : undefined}
                onclick={(event) => pickBuilding(ref, event.currentTarget)}
                onkeydown={(event) =>
                  keyPick(event, () => pickBuilding(ref, event.currentTarget))}
                onpointerenter={(event) =>
                  !dragged &&
                  showTip(event.currentTarget, buildingTip(ref), "info")}
                onpointerleave={(event) => hideTip(event.currentTarget, "info")}
              />
            {/if}
          {/each}
          {#each badges as badge (badge.refs.join())}
            <g
              class="badge"
              aria-hidden="true"
              transform="translate({badge.x} {badge.y}) scale({k})"
            >
              <rect x="-17" y="-10" width="34" height="20" />
              <circle cx="-7" cy="0" r="4.5" />
              <text x="6" y="5.5">{badge.count}</text>
            </g>
          {/each}
        {/if}
      </svg>
    {/if}

    {#if campus && mapState !== "fallback"}
      {#if plan && !planReady}
        <span class="plan-loading" role="status">正在載入平面圖…</span>
      {:else if plan}
        <span class="note">示意平面・依現場門牌為準</span>
      {:else}
        <div class="compass" role="img" aria-label="北方朝上">
          <svg viewBox="-15 -22 30 40" aria-hidden="true">
            <text x="0" y="-9">N</text>
            <path d="M0 -4L8 16L0 11L-8 16Z" />
          </svg>
        </div>
      {/if}
      {#snippet floorsStep(direction: 1 | -1)}
        <!-- For the pointer: keyboard focus scrolls the list by itself. -->
        <button
          type="button"
          class="floors-step"
          tabindex="-1"
          aria-hidden="true"
          disabled={direction < 0 ? !floorsMore.up : !floorsMore.down}
          onclick={() => stepFloors(direction)}
          ><svg viewBox="0 0 10 6"
            ><path d={direction < 0 ? "M1 5L5 1L9 5" : "M1 1L5 5L9 1"} /></svg
          ></button
        >
      {/snippet}
      <!-- One row along the bottom, all sitting on the same line. -->
      <div class="bottom" inert={stale}>
        {#if plan && planFloors.length > 1}
          <div class="floor-pick" bind:this={floorPick}>
            {#if floorsOpen}
              <div
                class="floors"
                id="plan-floors"
                transition:floorsGrow
                role="group"
                aria-label="樓層"
                style:max-height="{Math.max(120, frameH - 120)}px"
              >
                {#if floorsMore.any}
                  {@render floorsStep(-1)}
                {/if}
                <div
                  class="floor-list"
                  bind:this={floorList}
                  onscroll={measureFloors}
                >
                  {#each planFloors as item (item.floor)}
                    <button
                      type="button"
                      aria-pressed={item.id === plan.id}
                      disabled={!item.id}
                      title={item.id ? undefined : "這層還沒有平面圖"}
                      onclick={() => item.id && pickFloor(item.id)}
                      >{floorLabel(item.floor)}</button
                    >
                  {/each}
                </div>
                {#if floorsMore.any}
                  {@render floorsStep(1)}
                {/if}
              </div>
            {/if}
            <button
              class="floor-toggle"
              type="button"
              aria-expanded={floorsOpen}
              aria-controls={floorsOpen ? "plan-floors" : undefined}
              aria-label="選擇樓層，目前 {floorLabel(plan.floor)}"
              onclick={() => (floorsOpen = !floorsOpen)}
              ><span class="floor-tab" aria-hidden="true"
                ><svg viewBox="0 0 10 6"><path d="M1 5L5 1L9 5" /></svg></span
              >{floorLabel(plan.floor)}</button
            >
          </div>
        {:else if scale}
          <div class="scale" aria-hidden="true">
            <span>{scale.metres} m</span>
            <i style:width="{scale.px}px"></i>
          </div>
        {:else}
          <span></span>
        {/if}
        {#if !plan}<span class="credit">{campus.attribution}</span>{/if}
        <div class="zoom">
          <button
            type="button"
            aria-label="放大"
            disabled={!canZoomIn}
            onclick={() => zoomBy(0.6)}>＋</button
          >
          <button
            type="button"
            aria-label="縮小"
            disabled={!canZoomOut}
            onclick={() => zoomBy(1 / 0.6)}>－</button
          >
          <button
            type="button"
            aria-label="顯示全部"
            onclick={() => showAll(true)}
            ><svg viewBox="0 0 24 24" aria-hidden="true"
              ><path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5" /></svg
            ></button
          >
        </div>
      </div>
    {/if}
    {#if mapState === "loading"}<span class="loading">正在載入地圖…</span>{/if}
    {#if stale && campus && mapState !== "fallback"}
      <!-- Covers the out-of-date picture, as the list does, with the same way on. -->
      <div class="stale" role="status">
        <Icon name="clock" size={26} />
        <strong>這個時段已經開始了</strong>
        <p>地圖上的可借狀態已不準確。</p>
        {#if onjump}<Button variant="primary" onclick={onjump}
            >改查最近可借的時段</Button
          >{/if}
      </div>
    {/if}
  </div>

  {#if results && !plan}
    <ul class="legend" aria-label="圖例">
      <li><i class="lg count"><b></b>3</i>此時段可借間數</li>
      <li>點大樓篩選・有平面圖的大樓可進入</li>
    </ul>
  {:else if results}
    <ul class="legend" aria-label="圖例">
      <li><i class="lg ok"></i>可借</li>
      <li><i class="lg busy"></i>已占用</li>
      <li><i class="lg wait"></i>審核中</li>
      <li><i class="lg nomatch"></i>不符條件</li>
      {#if closed.length}<li><i class="lg closed"></i>不開放</li>{/if}
      <li><i class="lg mark"></i>標示中</li>
    </ul>
  {/if}
</div>

<style>
  .campus-map {
    display: flex;
    flex-direction: column;
    background: var(--paper);
  }
  .bar {
    display: flex;
    align-items: center;
    gap: 10px;
    /* same height on campus and plan, so the map below never shifts */
    height: 48px;
    box-sizing: border-box;
    padding: 6px 12px;
    border-bottom: var(--border) solid var(--board);
    font-size: 15px;
  }
  .hint {
    font-size: 12px;
    color: var(--text-muted);
  }
  .back {
    display: inline-flex;
    align-items: center;
    gap: 4px;
    height: 32px;
    padding: 0 10px;
    border: var(--border) solid var(--board);
    border-radius: var(--radius);
    background: var(--paper);
    color: var(--text);
    font: inherit;
    font-size: 14px;
    font-weight: 700;
    cursor: pointer;
  }
  .back:hover {
    background: var(--gold-pale);
  }
  .frame {
    position: relative;
    /* Square whatever is shown, so a plan never makes the panel taller. */
    aspect-ratio: 1 / 1;
    overflow: hidden;
    background: var(--sand);
    touch-action: none;
  }
  .frame > svg:first-child {
    display: block;
    width: 100%;
    height: 100%;
    cursor: grab;
    user-select: none;
  }
  .frame > svg.dragging {
    cursor: grabbing;
  }
  /* campus */
  .sea {
    fill: #d5deec;
  }
  .pitch {
    fill: var(--sand-deep);
    stroke: var(--paper);
  }
  .roads path {
    fill: none;
    stroke: var(--paper);
    stroke-linecap: round;
    stroke-linejoin: round;
  }
  .bld {
    fill: var(--paper);
    stroke: var(--board);
    cursor: pointer;
    transition: fill var(--duration-fast) var(--ease-out);
  }
  .bld.other {
    fill: #e8e1d2;
    stroke: #d3c9b4;
    stroke-width: 1;
    cursor: inherit;
  }
  .bld.has-plan {
    fill: var(--gold-pale);
  }
  .bld.dim {
    fill: var(--sand-deep);
    stroke: var(--line-strong);
  }
  /* No browser focus ring on a shape: keyboard focus shows as the hover fill. */
  .bld:focus,
  .room:focus {
    outline: none;
  }
  .bld:hover,
  .bld:focus-visible {
    fill: var(--gold-pale);
    stroke: var(--board);
    outline: none;
  }
  .bld.picked {
    fill: var(--gold);
    stroke: var(--board);
  }
  .badge {
    pointer-events: none;
  }
  .badge rect {
    fill: var(--board);
  }
  .badge circle {
    fill: var(--lamp-ok);
    stroke: var(--paper);
    stroke-width: 1.5;
  }
  .badge text {
    fill: var(--paper);
    font-family: var(--font-figure);
    font-size: 15px;
    font-weight: 700;
    text-anchor: middle;
  }
  /* floor plan */
  .plan-ground {
    fill: var(--paper);
  }
  .plan-loading {
    position: absolute;
    left: 50%;
    top: 50%;
    transform: translate(-50%, -50%);
    padding: 6px 12px 7px;
    background: var(--paper);
    border: var(--border) solid var(--board);
    font-size: 13px;
    animation: plan-wait 1.2s ease-in-out infinite alternate;
  }
  @keyframes plan-wait {
    from {
      opacity: 0.55;
    }
  }
  /* Faint enough that the rooms on top read as the things to pick. */
  .plan-lines {
    opacity: 0.42;
    pointer-events: none;
  }
  .plan-ground.lined {
    fill: var(--sand);
  }
  .closed {
    cursor: help;
    outline: none;
  }
  .closed rect {
    fill: var(--line);
    stroke: var(--line-strong);
    stroke-dasharray: 4 3;
  }
  .closed:hover rect,
  .closed:focus-visible rect {
    stroke: var(--gold-line);
    stroke-dasharray: none;
  }
  .closed text {
    fill: var(--text-muted);
    text-anchor: middle;
    dominant-baseline: middle;
    pointer-events: none;
  }
  .base {
    stroke: var(--line-strong);
  }
  .base.space,
  .base.wc {
    fill: var(--sand-deep);
  }
  .base.corridor,
  .base.entry {
    fill: var(--sand);
    stroke: none;
  }
  .base.stair {
    fill: var(--line);
  }
  .base.elev {
    fill: var(--line-strong);
  }
  .base-label {
    fill: var(--text-muted);
    text-anchor: middle;
    dominant-baseline: middle;
    pointer-events: none;
  }
  .room {
    cursor: pointer;
    outline: none;
  }
  .room polygon {
    fill: var(--paper);
    stroke: var(--board);
  }
  .room.look-nomatch polygon,
  .room.look-none polygon {
    fill: #ececea;
    stroke: var(--line-strong);
  }
  .room.look-none {
    cursor: default;
  }
  .room:hover polygon,
  .room:focus-visible polygon {
    stroke: var(--gold-line);
  }
  .room.marked .number {
    stroke: var(--gold);
  }
  .room.marked polygon {
    fill: var(--gold);
    stroke: var(--board);
  }
  .number {
    fill: var(--text);
    stroke: var(--paper);
    stroke-linejoin: round;
    paint-order: stroke;
    font-family: var(--font-figure);
    font-weight: 700;
    text-anchor: middle;
    dominant-baseline: middle;
    pointer-events: none;
  }
  .look-nomatch .number,
  .look-none .number {
    fill: var(--text-muted);
  }
  .lamp {
    stroke: var(--paper);
    pointer-events: none;
  }
  .look-ok .lamp {
    fill: var(--lamp-ok);
  }
  .look-busy .lamp {
    fill: var(--lamp-busy);
  }
  .look-wait .lamp {
    fill: var(--lamp-wait);
  }
  .look-nomatch .lamp {
    fill: var(--lamp-off);
  }
  .hatch-bg {
    fill: var(--paper);
  }
  .hatch-busy {
    fill: var(--lamp-busy);
  }
  .hatch-wait {
    fill: var(--lamp-wait);
  }
  .pin {
    pointer-events: none;
  }
  .pin path {
    fill: var(--gold);
    stroke: var(--board);
    stroke-width: 2.5;
  }
  .pin circle {
    fill: var(--board);
  }
  /* overlays */
  .bottom {
    position: absolute;
    left: 10px;
    right: 10px;
    bottom: 10px;
    display: flex;
    align-items: flex-end;
    justify-content: space-between;
    gap: 8px;
    pointer-events: none;
  }
  .bottom > * {
    pointer-events: auto;
  }
  .floor-pick {
    position: relative;
    /* exactly the button's height, so the list opens 6px above it */
    display: flex;
  }
  /* the size of a zoom button, showing the floor on screen; a caret over
     it says it opens upward */
  .floor-toggle {
    flex-direction: column;
    gap: 3px;
    display: inline-flex;
    align-items: center;
    justify-content: center;
    width: 38px;
    height: 38px;
    box-sizing: border-box;
    padding: 0;
    border: var(--border) solid var(--board);
    background: var(--board);
    color: var(--paper);
    font-family: var(--font-figure);
    font-size: 15px;
    line-height: 1;
    font-weight: 700;
    cursor: pointer;
  }
  .floor-toggle[aria-expanded="true"] {
    background: var(--gold);
    color: var(--on-gold);
  }
  .floor-tab {
    display: block;
    line-height: 0;
  }
  .floor-tab svg {
    width: 9px;
    height: 5px;
    fill: none;
    stroke: currentColor;
    stroke-width: 1.8;
    stroke-linecap: round;
    stroke-linejoin: round;
    transition: transform var(--duration-fast) var(--ease-out);
  }
  .floor-toggle[aria-expanded="true"] .floor-tab svg {
    transform: rotate(180deg);
  }
  /* opens upward from the button, like a menu */
  .floors {
    position: absolute;
    left: 0;
    bottom: calc(100% + 6px);
    display: flex;
    flex-direction: column;
    gap: 2px;
    width: 38px;
    box-sizing: border-box;
    padding: 2px;
    background: var(--board);
    transform-origin: bottom;
  }
  .floor-list {
    position: relative; /* offsetTop of its buttons, for scrolling to one */
    display: flex;
    flex-direction: column;
    gap: 2px;
    min-height: 0;
    overflow-y: auto;
    overscroll-behavior: contain;
    scrollbar-width: none;
  }
  .floor-list::-webkit-scrollbar {
    display: none;
  }
  .floors .floors-step {
    flex: none;
    display: grid;
    place-items: center;
    width: 34px;
    height: 18px;
    padding: 0;
    border: 0;
    background: transparent;
    color: var(--paper);
    cursor: pointer;
  }
  .floors .floors-step svg {
    width: 10px;
    height: 6px;
    fill: none;
    stroke: currentColor;
    stroke-width: 1.8;
  }
  .floors .floors-step:hover:not(:disabled) {
    background: var(--board-line);
  }
  .floors .floors-step:disabled {
    border: 0;
    color: var(--board-line);
    opacity: 1;
    cursor: default;
  }
  .floors button {
    flex: none;
    /* square: the list is 38px wide with 2px padding */
    width: 34px;
    height: 34px;
    padding: 0;
    border: var(--border) solid transparent;
    border-radius: var(--radius);
    background: transparent;
    color: var(--paper);
    font-family: var(--font-figure);
    font-size: 13px;
    font-weight: 700;
    cursor: pointer;
  }
  .floors button[aria-pressed="true"] {
    background: var(--gold);
    color: var(--on-gold);
    border-color: var(--paper);
  }
  .floors button:disabled {
    border-style: dashed;
    border-color: var(--board-line);
    color: var(--board-muted);
    opacity: 0.7;
    cursor: not-allowed;
  }
  .compass {
    position: absolute;
    top: 10px;
    right: 10px;
    width: 38px;
    height: 38px;
    box-sizing: border-box;
    padding: 3px;
    background: var(--paper);
    border: var(--border) solid var(--board);
  }
  .compass svg {
    display: block;
    width: 100%;
    height: 100%;
  }
  .compass text {
    fill: var(--board);
    font-family: var(--font-figure);
    font-size: 12px;
    font-weight: 700;
    text-anchor: middle;
  }
  .compass path {
    fill: var(--board);
  }
  .scale,
  .note,
  .loading {
    padding: 3px 8px 5px;
    background: var(--paper);
    border: var(--border) solid var(--board);
    font-size: 12px;
  }
  .note,
  .loading {
    position: absolute;
    left: 10px;
    bottom: 10px;
  }
  .scale {
    flex: none;
    display: flex;
    flex-direction: column;
    gap: 2px;
  }
  .scale span {
    font-family: var(--font-figure);
    font-weight: 700;
    font-size: 13px;
  }
  .scale i {
    display: block;
    height: 5px;
    border: var(--border) solid var(--board);
    border-top: 0;
  }
  .note {
    left: 50%;
    top: 10px;
    bottom: auto;
    transform: translateX(-50%);
    white-space: nowrap;
    color: var(--text-soft);
  }
  .zoom {
    flex: none;
    display: flex;
    flex-direction: column;
    border: var(--border) solid var(--board);
    background: var(--paper);
  }
  .zoom button {
    display: grid;
    place-items: center;
    width: 34px;
    height: 34px;
    padding: 0;
    border: 0;
    background: var(--paper);
    color: var(--board);
    font-size: 18px;
    font-weight: 700;
    cursor: pointer;
  }
  .zoom button + button {
    border-top: var(--border) solid var(--board);
  }
  .zoom button:hover:not(:disabled) {
    background: var(--gold-pale);
  }
  .zoom button:disabled {
    color: var(--line-strong);
    cursor: default;
  }
  .zoom svg {
    width: 18px;
    height: 18px;
    fill: none;
    stroke: currentColor;
    stroke-width: 2.4;
  }
  .floors button:focus-visible,
  .floor-toggle:focus-visible,
  .zoom button:focus-visible,
  .back:focus-visible {
    outline: 3px solid var(--gold-line);
    outline-offset: 2px;
  }
  /* between scale and zoom, its last line on their bottom edge */
  .credit {
    flex: 1;
    min-width: 0;
    line-height: 1.2;
    text-align: center;
    font-size: 10px;
    color: var(--text-muted);
    pointer-events: none;
  }
  .stale {
    position: absolute;
    inset: 0;
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    gap: 8px;
    padding: 24px;
    background: color-mix(in srgb, var(--paper) 86%, transparent);
    color: var(--text-soft);
    font-size: 14px;
    text-align: center;
    animation: stale-in var(--duration-fast) var(--ease-out);
  }
  .stale :global(svg) {
    color: var(--gold-line);
  }
  .stale strong {
    color: var(--text);
    font-size: 16px;
  }
  .stale p {
    margin: 0 0 6px;
  }
  @keyframes stale-in {
    from {
      opacity: 0;
    }
  }
  .fallback {
    display: flex;
    flex-direction: column;
    justify-content: center;
    gap: 6px;
    height: 100%;
    padding: 24px;
    border: var(--border) dashed var(--line-strong);
    color: var(--text-muted);
    font-size: 14px;
  }
  .fallback :global(svg) {
    color: var(--gold-line);
  }
  .fallback strong {
    color: var(--text);
  }
  .fallback p {
    margin: 0;
  }
  .legend {
    display: flex;
    align-items: center;
    flex-wrap: wrap;
    min-height: 42px;
    box-sizing: border-box;
    gap: 6px 10px;
    margin: 0;
    padding: 10px 12px;
    border-top: var(--border) solid var(--board);
    list-style: none;
    font-size: 12px;
    color: var(--text-soft);
  }
  .legend li {
    display: flex;
    align-items: center;
    gap: 5px;
  }
  .lg {
    width: 16px;
    height: 12px;
    border: var(--border) solid var(--board);
  }
  .lg.ok {
    background: var(--paper);
  }
  .lg.busy {
    background: repeating-linear-gradient(
      135deg,
      var(--lamp-busy) 0 3px,
      var(--paper) 3px 7px
    );
  }
  .lg.wait {
    background: repeating-linear-gradient(
      135deg,
      var(--lamp-wait) 0 3px,
      var(--paper) 3px 7px
    );
  }
  .lg.nomatch {
    background: #ececea;
    border-color: var(--line-strong);
  }
  .lg.closed {
    background: var(--line);
    border: 1.5px dashed var(--line-strong);
  }
  .lg.mark {
    background: var(--gold);
  }
  /* the campus badge in small */
  .lg.count {
    display: inline-flex;
    align-items: center;
    gap: 3px;
    width: auto;
    height: 16px;
    box-sizing: border-box;
    line-height: 1;
    padding: 0 4px;
    background: var(--board);
    color: var(--paper);
    font-family: var(--font-figure);
    font-style: normal;
    font-weight: 700;
    font-size: 11px;
  }
  .lg.count b {
    width: 7px;
    height: 7px;
    border-radius: 50%;
    background: var(--lamp-ok);
    box-shadow: 0 0 0 1.5px var(--paper);
  }
  @media (prefers-reduced-motion: reduce) {
    .bld {
      transition: none;
    }
    .stale,
    .plan-loading {
      animation: none;
    }
  }
</style>
