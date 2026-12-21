<script lang="ts">
  import { onDestroy, onMount, tick, untrack } from "svelte";
  import { replaceState } from "$app/navigation";
  import { page } from "$app/state";
  import { tabFrom, tabHref } from "#lib/ui/tabParam.ts";
  import { linkedReservation } from "#lib/ui/linked.ts";
  import {
    api,
    initialize,
    profile,
    session,
    ready,
    json,
    message,
    refreshNotifications,
  } from "#lib/api.ts";
  import { dateInput, formatDateTime, formatTime } from "#lib/time.ts";
  import { borrowerOptions } from "#lib/borrower-options.ts";
  import type {
    Reservation,
    Profile,
    Violation,
    Room,
    Collection,
    Conflict,
    Status,
  } from "#lib/types.ts";
  import Button from "#lib/ui/Button.svelte";
  import ConfirmModal from "#lib/ui/ConfirmModal.svelte";
  import EmptyState from "#lib/ui/EmptyState.svelte";
  import Field from "#lib/ui/Field.svelte";
  import Light from "#lib/ui/Light.svelte";
  import PageTitle from "#lib/ui/PageTitle.svelte";
  import type { Column } from "#lib/ui/columns.ts";
  import { flip } from "svelte/animate";
  import { closeGap, leave, motion } from "#lib/motion.ts";
  import Pager from "#lib/ui/Pager.svelte";
  import PointsMeter from "#lib/ui/PointsMeter.svelte";
  import Select from "#lib/ui/Select.svelte";
  import LoadingShape from "#lib/ui/LoadingShape.svelte";
  import RefreshVeil from "#lib/ui/RefreshVeil.svelte";
  import Stepper from "#lib/ui/Stepper.svelte";
  import {
    checks,
    pointToButton,
    tooltip,
    tooltipIfClipped,
    type Problem,
  } from "#lib/ui/tip.ts";
  import { recall, remember } from "#lib/recall.ts";
  import { skeletonTimer } from "#lib/skeleton.ts";
  import Tabs from "#lib/ui/Tabs.svelte";
  import FloorPlans from "#lib/map/FloorPlans.svelte";
  import UpdatePill from "#lib/ui/UpdatePill.svelte";
  import PagerBone from "#lib/ui/PagerBone.svelte";
  import { fitRows, skeletonRows, turnPage } from "#lib/ui/paging.ts";
  import {
    autoRefresh,
    diffById,
    diffCount,
    pageChanges,
    same,
    staysInPlace,
    userBusy,
  } from "#lib/refresh.ts";
  import { showToast } from "#lib/ui/toast.ts";
  import { lampForStatus, lampText } from "#lib/ui/lamps.ts";
  import ReservationDetail from "#lib/ui/ReservationDetail.svelte";
  import ReviewBoard from "#lib/ui/ReviewBoard.svelte";
  import BatchReviewPicker from "#lib/ui/BatchReviewPicker.svelte";
  import CourseScheduleSync from "#lib/components/CourseScheduleSync.svelte";
  import RoomClosures from "#lib/components/RoomClosures.svelte";
  import RoomCreate from "#lib/components/RoomCreate.svelte";
  import ReservationRoomFilterForm from "#lib/ui/ReservationRoomFilterForm.svelte";
  import { matches } from "#lib/ui/buildings.ts";
  import {
    addPendingReview,
    addReservationRoomFilters,
    keyStateOptions,
    reviewCheckOptions,
    savedReservationRoomFilters,
    savedReservationStatusFilters,
    saveReservationRoomFilters,
    saveReservationStatusFilters,
    type ReservationRoomFilters,
  } from "#lib/ui/reservationRoomFilters.ts";
  import {
    handOverBlock,
    isOverdue,
    lampForReservation,
    latestReply,
  } from "#lib/ui/reservationInfo.ts";
  import { shortDate } from "#lib/ui/dates.ts";

  type Tab =
    "pending" | "keys" | "records" | "users" | "violations" | "maps" | "plans";
  type ManagedRoom = Room & {
    outstanding_reservations: number;
  };

  // The tabs that list reservations, one table between them.
  const listsRecords = (id: Tab) =>
    id === "pending" || id === "keys" || id === "records";
  type Action = {
    label: string;
    next: Status;
    variant: "board" | "danger" | "secondary";
  };
  type Confirm =
    | { kind: "status"; record: Reservation; action: Action }
    | { kind: "suspend"; user: Profile }
    | { kind: "resolve"; violation: Violation }
    | { kind: "violation" }
    | { kind: "room-availability"; room: ManagedRoom };

  const TAB_IDS: Tab[] = [
    "pending",
    "keys",
    "records",
    "users",
    "violations",
    "maps",
    "plans",
  ];
  let tab = $state<Tab>(tabFrom(page.url, TAB_IDS, "pending"));
  let floorPlans = $state<ReturnType<typeof FloorPlans>>();
  let roomFilters = $state(savedReservationRoomFilters());
  let buildings = $state<string[]>([]);
  // Open rooms, for each building's code beside its name in the filter.
  let buildingRooms = $state<{ building: string; code: string }[]>([]);
  let batchPickerOpen = $state(false);
  function applyRoomFilters(filters: ReservationRoomFilters) {
    roomFilters = filters;
    saveReservationRoomFilters(roomFilters);
    reloadReservationFilters();
  }

  function reloadReservationFilters() {
    void load(true, false, true);
  }

  function applyStatusFilters() {
    rememberStatusFilters();
    reloadReservationFilters();
  }

  function rememberStatusFilters() {
    saveReservationStatusFilters({
      recordStatus: filterStatus,
      reviewCheck,
      keyState,
      keyScope,
    });
  }

  function clearActiveFilters() {
    if (tab === "pending") reviewCheck = "";
    if (tab === "records") filterStatus = "";
    if (tab === "keys") {
      keyState = "";
      keyScope = "today";
    }
    rememberStatusFilters();
    applyRoomFilters({ building: "", roomQuery: "" });
  }

  async function loadBuildings() {
    try {
      await initialize();
      if (!active || $profile?.role !== "admin") return;
      const [result, open] = await Promise.all([
        api<{ items: string[] }>("/admin/reservations/buildings"),
        api<Collection<Room>>("/rooms").catch(() => ({ items: [] })),
      ]);
      if (active) {
        buildings = result.items;
        buildingRooms = open.items;
      }
    } catch (cause) {
      if (active) showToast(message(cause), "error");
    }
  }

  function refreshAfterBatchReview() {
    recordOffset = 0;
    void load(true);
    void refreshNotifications().catch(() => {});
  }
  // Fixed column widths shared by each table and its loading skeleton.
  const recordColumns: Column[] = $derived(
    tab === "pending"
      ? [
          { label: "申請人", width: "10%" },
          { label: "教室", width: "11%" },
          { label: "時段", width: "13%" },
          { label: "登記時間", width: "10%" },
          { label: "人數", width: "6%", num: true },
          { label: "借用事由", width: "14%" },
          { label: "檢查", width: "14%" },
          { label: "操作", width: "22%" },
        ]
      : tab === "keys"
        ? [
            { label: "借用人", width: "14%" },
            { label: "教室", width: "18%" },
            { label: "時段", width: "15%" },
            { label: "人數", width: "7%", num: true },
            { label: "狀態", width: "18%" },
            { label: "操作", width: "28%" },
          ]
        : [
            { label: "申請人", width: "12%" },
            { label: "教室", width: "16%" },
            { label: "時段", width: "13%" },
            { label: "登記時間", width: "12%" },
            { label: "人數", width: "7%", num: true },
            { label: "借用事由", width: "24%" },
            { label: "狀態", width: "16%" },
          ],
  );
  const roomColumns: Column[] = [
    { label: "教室", width: "44%" },
    { label: "借用狀態", width: "28%" },
    { label: "操作", width: "28%" },
  ];

  // A row shows the purpose and the newest reply; the detail sheet
  // (opened from the purpose) shows all of it.
  let detail = $state<Reservation | null>(null);
  let detailOpen = $state(false);
  function showDetail(record: Reservation) {
    detail = record;
    // The review board starts with every overlapping request ticked.
    rejectIds = waitingConflicts(record).map((c) => c.id);
    detailOpen = true;
  }
  // 記錄違規 from a record: borrower and booking filled in.
  let linkedRecord = $state<Reservation | null>(null);
  function recordViolation(record: Reservation) {
    detailOpen = false;
    selectedViolationUser = {
      id: record.user_id,
      name: record.user_name || record.user_id,
      role: "borrower",
    } as Profile;
    violationUser = record.user_id;
    violationReservation = record.id;
    linkedRecord = record;
    tab = "violations";
    changeTab();
    window.scrollTo({ top: 0 });
  }
  const userColumns: Column[] = [
    { label: "姓名", width: "16%" },
    { label: "系所・證號", width: "15%" },
    { label: "聯絡方式", width: "23%" },
    { label: "違規點數", width: "11%" },
    { label: "身分", width: "10%" },
    { label: "帳號", width: "10%" },
    { label: "操作", width: "15%" },
  ];
  const violationColumns: Column[] = [
    { label: "借用人", width: "12%" },
    { label: "點數", width: "8%", num: true },
    { label: "原因", width: "27%" },
    { label: "記錄時間", width: "22%" },
    { label: "狀態", width: "13%" },
    { label: "操作", width: "18%" },
  ];
  let loading = $state(true);
  let filtering = $state(false);
  let filterError = $state("");
  let busy = $state("");
  let error = $state(""); // loading failed: shown where the tab content goes
  let records = $state<Reservation[]>([]);
  let users = $state<Profile[]>([]);
  let violations = $state<Violation[]>([]);
  let rooms = $state<ManagedRoom[]>([]);
  let managedRoomFilters = $state<ReservationRoomFilters>({
    building: "",
    roomQuery: "",
  });
  const managedRoomBuildings = $derived([
    ...new Set(rooms.map((room) => room.building)),
  ]);
  const filteredManagedRooms = $derived(
    rooms.filter(
      (room) =>
        (!managedRoomFilters.building ||
          room.building === managedRoomFilters.building) &&
        matches(managedRoomFilters.roomQuery, room.name, room.code),
    ),
  );
  // The room list pages in the browser: every room is already loaded.
  let roomLimit = $state(10);
  let syncReport = $state("");
  let roomOffset = $state(0);
  // Kept on a real page when the list shrinks under it.
  const roomPageOffset = $derived(
    Math.min(
      roomOffset,
      Math.max(
        0,
        Math.floor((filteredManagedRooms.length - 1) / roomLimit) * roomLimit,
      ),
    ),
  );
  const pagedManagedRooms = $derived(
    filteredManagedRooms.slice(roomPageOffset, roomPageOffset + roomLimit),
  );
  let recordTotal = $state(0);
  let userTotal = $state(0);
  let violationTotal = $state(0);
  let recordOffset = $state(0);
  let userOffset = $state(0);
  let violationOffset = $state(0);
  const initialStatusFilters = savedReservationStatusFilters();
  let reviewCheck = $state(initialStatusFilters.reviewCheck);
  let filterStatus = $state(initialStatusFilters.recordStatus);
  let keyState = $state(initialStatusFilters.keyState);
  // 鑰匙: today's bookings and every key still out, or everything open.
  let keyScope = $state(initialStatusFilters.keyScope);
  const keyScopes = [
    { value: "today" as const, label: "今天" },
    { value: "all" as const, label: "全部" },
  ];
  // Approving: the overlapping pending requests to reject in the same step.
  let rejectIds = $state<string[]>([]);
  let rejectReason = $state("");
  let reason = $state("");
  let violationUser = $state("");
  let violationReservation = $state("");
  let violationPoints = $state(1);
  let violationReason = $state("");
  let selectedViolationUser = $state<Profile | null>(null);
  // The 違規借用人 picker searches borrowers on the server (name, 學號,
  // email, department) instead of paging through every account.
  let borrowerResults = $state<Profile[]>([]);
  let searchingBorrowers = $state(false);
  let borrowerError = $state("");
  let borrowerSearch = 0;
  let borrowerTimer: ReturnType<typeof setTimeout> | undefined;
  const violationChoices = $derived(
    borrowerOptions(borrowerResults, selectedViolationUser),
  );
  // The borrower's open points now and after this record: 3 suspends.
  const pointsNow = $derived(
    violationUser && selectedViolationUser?.id === violationUser
      ? selectedViolationUser.violation_points
      : undefined,
  );
  const pointsAfter = $derived(
    pointsNow === undefined ? undefined : pointsNow + (violationPoints ?? 0),
  );
  function searchBorrowers(query: string) {
    clearTimeout(borrowerTimer);
    const current = ++borrowerSearch;
    searchingBorrowers = true;
    borrowerError = "";
    borrowerResults = [];
    borrowerTimer = setTimeout(async () => {
      try {
        const params = new URLSearchParams({ role: "borrower", limit: "20" });
        if (query.trim()) params.set("q", query.trim());
        const result = await api<Collection<Profile>>(`/admin/users?${params}`);
        if (current === borrowerSearch) borrowerResults = result.items;
      } catch (cause) {
        if (current === borrowerSearch) borrowerError = message(cause);
      } finally {
        if (current === borrowerSearch) searchingBorrowers = false;
      }
    }, 250);
  }
  let confirm = $state<Confirm | null>(null);
  let confirmOpen = $state(false);
  // The open dialog's problem: floated on its confirm button.
  let modalError = $state("");
  $effect(() => {
    if (!modalError) return;
    const text = modalError;
    modalError = "";
    void pointToButton("dialog[open] footer button:last-child", text);
  });
  // Page size for every admin table, remembered on this browser (API max 100).
  const PAGE_SIZES = [10, 20, 50, 100];
  const SIZE_KEY = "admin-page-size";
  const storedSize = Number(
    typeof localStorage === "undefined" ? 0 : localStorage.getItem(SIZE_KEY),
  );
  let limit = $state(PAGE_SIZES.includes(storedSize) ? storedSize : 20);
  function setLimit(size: number) {
    limit = size;
    localStorage.setItem(SIZE_KEY, String(size));
    recordOffset = 0;
    userOffset = 0;
    violationOffset = 0;
    void load();
  }
  let generation = 0;
  let active = true;
  // One tab's rows as fetched, applied together.
  type Snapshot =
    | { kind: "records"; items: Reservation[]; total: number }
    | { kind: "users"; items: Profile[]; total: number }
    | { kind: "violations"; items: Violation[]; total: number }
    | { kind: "rooms"; items: ManagedRoom[] };
  // Fresh rows that would move the table wait here for the user.
  let pending = $state<{ snapshot: Snapshot; count: number } | null>(null);

  // Conflicts already holding the room (核准 is refused) and waiting ones.
  const heldConflicts = (record: Reservation) =>
    (record.conflicts ?? []).filter((c) => c.status !== "pending");
  const waitingConflicts = (record: Reservation) =>
    (record.conflicts ?? []).filter((c) => c.status === "pending");
  const rejectReasons = [
    "該時段已核准其他借用",
    "借用人數超過教室容量",
    "借用事由不明確，請補充後重新申請",
    "該時段教室另有安排",
  ];
  // A red dot on 借用審核 while an immediate request waits (15 minutes to
  // review it), seen from every tab; checked with each refresh round.
  let immediateWaiting = $state(false);
  async function checkImmediate() {
    if ($profile?.role !== "admin") return;
    try {
      const result = await api<Collection<Reservation>>(
        "/reservations?status=pending&mode=immediate&limit=1",
      );
      immediateWaiting = (result.total ?? result.items.length) > 0;
    } catch {
      // Keep the last answer; the next round tries again.
    }
  }
  const tabs: { id: Tab; label: string; alert?: string }[] = $derived([
    {
      id: "pending",
      label: "借用審核",
      alert: immediateWaiting ? "有即時借用待審核" : undefined,
    },
    { id: "keys", label: "鑰匙" },
    { id: "records", label: "借用紀錄" },
    { id: "users", label: "使用者" },
    { id: "violations", label: "違規紀錄" },
    { id: "maps", label: "教室管理" },
    { id: "plans", label: "平面圖" },
  ]);
  const statusOptions = [
    { value: "", label: "所有狀態" },
    { value: "pending", label: "審核中" },
    { value: "approved", label: "已核准" },
    { value: "checked_out", label: "使用中" },
    { value: "completed", label: "已歸還" },
    { value: "rejected", label: "已拒絕" },
    { value: "cancelled", label: "已取消" },
  ];
  // Each action lives on one tab: review (and cancelling a request) on
  // 借用審核; keys, and cancelling before the key is out, on 鑰匙.
  // 借用紀錄 only reads (its sheet keeps 記錄違規).
  function actionsFor(record: Reservation, on: Tab): Action[] {
    const cancel: Action = {
      label: "取消借用",
      next: "cancelled",
      variant: "secondary",
    };
    if (on === "pending" && record.status === "pending")
      return [
        { label: "核准", next: "approved", variant: "board" },
        { label: "拒絕", next: "rejected", variant: "danger" },
        cancel,
      ];
    if (on === "keys" && record.status === "approved")
      return [
        { label: "交付鑰匙", next: "checked_out", variant: "board" },
        cancel,
      ];
    if (on === "keys" && record.status === "checked_out")
      return [{ label: "記錄歸還", next: "completed", variant: "board" }];
    return [];
  }
  // Unreviewed past this the server refuses approval and its worker cancels
  // the request: a scheduled one at its start, an immediate one 15 minutes
  // after (the server's review_deadline).
  const IMMEDIATE_REVIEW_MS = 15 * 60_000;
  const isExpired = (record: Reservation, at: number) =>
    record.status === "pending" &&
    (Date.parse(record.starts_at) +
      (record.mode === "immediate" ? IMMEDIATE_REVIEW_MS : 0) <=
      at ||
      Date.parse(record.ends_at) <= at);
  /** Why an action cannot be taken now (shown on its disabled button). */
  function blockedReason(record: Reservation, action: Action, at: number) {
    if (action.next === "checked_out") return handOverBlock(record, at);
    if (action.next === "approved" && isExpired(record, at))
      return record.mode === "immediate"
        ? "即時借用開始已逾 15 分鐘，無法核准；系統會自動取消"
        : "借用已開始，無法核准；系統會自動取消";
    return undefined;
  }
  // Lamps and the hand-over button follow the clock, not only the data.
  let now = $state(Date.now());
  onMount(() => {
    const timer = setInterval(() => (now = Date.now()), 30_000);
    return () => clearInterval(timer);
  });

  onDestroy(() => {
    active = false;
    generation++;
  });
  $effect(() => {
    if ($profile?.role === "admin") void load();
    else loading = !$ready;
  });

  // A handled row slides out and the rest close up. Rows swapped as a whole
  // (another tab, filter or page, or a remembered answer) change at once:
  // pending and records share one table, so their rows would slide away.
  let still = 0;
  async function swapRows(snapshot: Snapshot) {
    still++;
    applySnapshot(snapshot);
    await tick();
    still--;
  }
  const leaveRow = (node: Element) => (still ? { duration: 0 } : leave(node));
  const closeRows = () => (still ? { duration: 0 } : closeGap());

  // quiet: refresh after an action without swapping the table for bones.
  // A view seen before (tab, filter, page) shows its last answer at once
  // while the fresh one comes; not after an action, whose rows it predates.
  async function load(quiet = false, reuse = !quiet, filterChange = false) {
    if (!active) return;
    const current = ++generation;
    // Untracked: load runs inside an effect that must not rerun on these.
    const { key, kept } = untrack(() => {
      const key = viewKey(filterChange ? 0 : recordOffset);
      const kept = reuse ? recall<Snapshot>($session?.user.id, key) : undefined;
      if (kept) void swapRows(kept);
      return { key, kept };
    });
    if (!quiet) loading = !kept;
    const settle = skeletonTimer();
    filtering = filterChange;
    filterError = "";
    error = "";
    pending = null;
    try {
      await initialize();
      const owner = $session?.user.id;
      if (
        !active ||
        current !== generation ||
        !owner ||
        $profile?.role !== "admin"
      )
        return;
      void checkImmediate();
      const valid = () =>
        active &&
        current === generation &&
        $session?.user.id === owner &&
        $profile?.role === "admin";
      const snapshot = await fetchTab(filterChange ? 0 : recordOffset);
      if (loading) await settle();
      if (!valid()) return;
      remember(owner, key, snapshot);
      if (filterChange) recordOffset = 0;
      // After an action (no reuse) its row slides out; otherwise a swap.
      if (reuse || filterChange) await swapRows(snapshot);
      else applySnapshot(snapshot);
    } catch (cause) {
      if (active && current === generation) {
        if (filterChange) filterError = message(cause);
        else error = message(cause);
      }
    } finally {
      if (active && current === generation) {
        loading = false;
        filtering = false;
      }
    }
  }

  // What a fetch of the open tab depends on: one remembered answer each.
  const viewKey = (offset = recordOffset) =>
    tab === "users"
      ? `admin:users:${limit}:${userOffset}`
      : tab === "violations"
        ? `admin:violations:${limit}:${violationOffset}`
        : tab === "maps" || tab === "plans"
          ? "admin:rooms"
          : `admin:${tab}:${tab === "records" ? filterStatus : tab === "keys" ? `${keyScope}:${keyState}` : reviewCheck}:${limit}:${offset}:${JSON.stringify(roomFilters)}`;
  // The open tab's rows, from the server, at the current page.
  async function fetchTab(offset = recordOffset): Promise<Snapshot> {
    if (listsRecords(tab)) {
      const params = addReservationRoomFilters(
        new URLSearchParams({
          limit: String(limit),
          offset: String(offset),
        }),
        roomFilters,
      );
      if (tab === "pending") addPendingReview(params, reviewCheck);
      else if (tab === "keys") {
        params.set("keys", "true");
        if (keyState) params.set("key_state", keyState);
        if (keyScope === "today") params.set("day", dateInput(new Date()));
      } else if (filterStatus) params.set("status", filterStatus);
      const result = await api<Collection<Reservation>>(
        `/reservations?${params}`,
      );
      return {
        kind: "records",
        items: result.items,
        total: result.total ?? result.items.length,
      };
    }
    if (tab === "users") {
      const result = await api<Collection<Profile>>(
        `/admin/users?limit=${limit}&offset=${userOffset}`,
      );
      return {
        kind: "users",
        items: result.items,
        total: result.total ?? result.items.length,
      };
    }
    if (tab === "violations") {
      const result = await api<Collection<Violation>>(
        `/admin/violations?limit=${limit}&offset=${violationOffset}`,
      );
      return {
        kind: "violations",
        items: result.items,
        total: result.total ?? result.items.length,
      };
    }
    const result = await api<Collection<ManagedRoom>>("/admin/rooms");
    return { kind: "rooms", items: result.items };
  }
  function applySnapshot(snapshot: Snapshot) {
    if (snapshot.kind === "records") {
      records = snapshot.items;
      recordTotal = snapshot.total;
    } else if (snapshot.kind === "users") {
      users = snapshot.items;
      userTotal = snapshot.total;
    } else if (snapshot.kind === "violations") {
      violations = snapshot.items;
      violationTotal = snapshot.total;
    } else {
      rooms = snapshot.items;
    }
  }
  const shownRows = (kind: Snapshot["kind"]): { id: string }[] =>
    kind === "records"
      ? records
      : kind === "users"
        ? users
        : kind === "violations"
          ? violations
          : rooms;
  const shownTotal = (kind: Snapshot["kind"]) =>
    kind === "records"
      ? recordTotal
      : kind === "users"
        ? userTotal
        : kind === "violations"
          ? violationTotal
          : rooms.length;

  // Background rounds refresh rooms directly. On paged tabs, changes
  // that would move rows wait behind the update pill.
  async function refresh() {
    void checkImmediate();
    if (
      !active ||
      loading ||
      filtering ||
      filterError ||
      (error && tab !== "maps" && tab !== "plans") ||
      busy
    )
      return;
    if ($profile?.role !== "admin") return;
    const current = generation;
    const owner = $session?.user.id;
    const key = viewKey();
    const snapshot = await fetchTab();
    if (!active || current !== generation || loading) return;
    if ($session?.user.id !== owner) return;
    if (snapshot.kind === "rooms") {
      if (busy || userBusy()) return;
      remember(owner, key, snapshot);
      if (!same(rooms, snapshot.items)) applySnapshot(snapshot);
      error = "";
      return;
    }
    remember(owner, key, snapshot);
    const shown = shownRows(snapshot.kind);
    const diff = diffById(shown, snapshot.items);
    const sameOrder =
      shown.map((row) => row.id).join() ===
      snapshot.items.map((row) => row.id).join();
    // Nothing on screen to push around: rows can just come in.
    if ((staysInPlace(diff) && sameOrder) || !shown.length) {
      if (diffCount(diff) || snapshot.total !== shownTotal(snapshot.kind))
        applySnapshot(snapshot);
      pending = null;
    } else
      pending = {
        snapshot,
        count: pageChanges(diff, shownTotal(snapshot.kind), snapshot.total),
      };
  }
  // The open tab's paging, for the pagers above and below its table.
  const paging = $derived(
    tab === "users"
      ? {
          label: "使用者分頁",
          offset: userOffset,
          total: userTotal,
          unit: "人",
          disabled: false,
        }
      : tab === "violations"
        ? {
            label: "違規紀錄分頁",
            offset: violationOffset,
            total: violationTotal,
            unit: "筆",
            disabled: busy !== "",
          }
        : {
            label: "借用紀錄分頁",
            offset: recordOffset,
            total: recordTotal,
            unit: "筆",
            disabled: filtering || !!filterError,
          },
  );
  // Page turns keep the table on screen (dimmed if slow) instead of bones;
  // from the pager below a long table, scroll back up first, then swap.
  let turning = $state(false);
  let flipping = false;
  async function goPage(delta: -1 | 1) {
    if (flipping) return;
    flipping = true;
    await turnPage(".paged", async () => {
      if (tab === "users") userOffset += delta * limit;
      else if (tab === "violations") violationOffset += delta * limit;
      else recordOffset += delta * limit;
      turning = true;
      await load(true, true);
      await tick();
      turning = false;
    });
    flipping = false;
  }
  function applyPending() {
    if (!pending) return;
    applySnapshot(pending.snapshot);
    pending = null;
  }
  onMount(() => autoRefresh(refresh));
  $effect(() => {
    if ($profile?.role === "admin") untrack(() => void loadBuildings());
  });
  // From a notification: open that booking's detail once, on the tab that
  // handles it (逾時未還 → 鑰匙, where 記錄違規 is next to it).
  $effect(() => {
    if ($profile?.role !== "admin") return;
    const { id, rest } = linkedReservation(page.url);
    if (!id) return;
    untrack(() => {
      replaceState(rest, page.state);
      api<Reservation>(`/reservations/${encodeURIComponent(id)}`)
        .then((record) => {
          const home: Tab =
            record.status === "pending"
              ? "pending"
              : record.status === "approved" || record.status === "checked_out"
                ? "keys"
                : "records";
          if (tab !== home) {
            tab = home;
            changeTab();
          }
          showDetail(record);
        })
        .catch((cause) => showToast(message(cause), "error"));
    });
  });

  function changeTab() {
    replaceState(tabHref(page.url, tab, "pending"), page.state);
    // 借用審核, 鑰匙 and 借用紀錄 share the record list: its size is unknown.
    recordTotal = 0;
    recordOffset = 0;
    userOffset = 0;
    violationOffset = 0;
    void load();
  }
  // A row's button. Approving a request that overlaps others goes through
  // the review board first, so the times and purposes are seen before any
  // of them is rejected with it.
  function openAction(record: Reservation, action: Action) {
    if (action.next === "approved" && record.conflicts?.length)
      showDetail(record);
    else ask({ kind: "status", record, action });
  }
  function ask(next: Confirm, keepTicks = false) {
    confirm = next;
    reason = "";
    // Approving: every overlapping pending request is ticked to go too,
    // unless the review board already set the ticks.
    if (!keepTicks)
      rejectIds =
        next.kind === "status" && next.action.next === "approved"
          ? waitingConflicts(next.record).map((c) => c.id)
          : [];
    rejectReason = "該時段已核准其他借用";
    modalError = "";
    confirmOpen = true;
  }
  function done(text: string) {
    confirmOpen = false;
    showToast(text);
  }

  async function updateStatus(record: Reservation, action: Action) {
    if (action.next === "rejected" && !reason.trim()) {
      modalError = "拒絕申請時，請填寫原因。";
      return;
    }
    const rejecting = action.next === "approved" ? rejectIds : [];
    if (rejecting.length && rejectReason.trim().length < 2) {
      modalError = "一併拒絕時，請填寫拒絕原因。";
      return;
    }
    busy = record.id;
    modalError = "";
    try {
      const updated = await api<Reservation & { rejected_ids?: string[] }>(
        `/reservations/${record.id}/status`,
        {
          method: "PATCH",
          body: json({
            status: action.next,
            ...(reason.trim() ? { reason: reason.trim() } : {}),
            ...(rejecting.length
              ? { reject_ids: rejecting, reject_reason: rejectReason.trim() }
              : {}),
          }),
        },
      );
      await load(true);
      await refreshNotifications({ afterWrite: true });
      const rejected = updated.rejected_ids?.length ?? 0;
      done(
        `借用紀錄已更新為「${lampText(lampForStatus(updated.status))}」` +
          (rejected ? `，並拒絕 ${rejected} 筆重疊申請。` : "。"),
      );
    } catch (cause) {
      modalError = message(cause);
    } finally {
      busy = "";
    }
  }
  async function suspend(user: Profile) {
    busy = user.id;
    modalError = "";
    try {
      await api(`/admin/users/${user.id}`, {
        method: "PATCH",
        body: json({ suspended: !user.suspended }),
      });
      await load(true);
      done(
        user.suspended
          ? "帳號已恢復借用資格。"
          : "帳號已停權，新的借用申請將立即被阻擋。",
      );
    } catch (cause) {
      modalError = message(cause);
    } finally {
      busy = "";
    }
  }
  // The borrower is our own Select, not a form field: checked alongside.
  function violationProblems(): Problem[] {
    const trigger = document.querySelector<HTMLElement>(
      ".violation-form .select .trigger",
    );
    if (violationUser || !trigger) {
      trigger?.removeAttribute("aria-invalid");
      return [];
    }
    trigger.setAttribute("aria-invalid", "true");
    return [{ field: trigger, text: "請選擇違規借用人" }];
  }
  function reviewViolation() {
    ask({ kind: "violation" });
  }
  async function addViolation() {
    busy = "violation";
    modalError = "";
    try {
      await api("/admin/violations", {
        method: "POST",
        body: json({
          user_id: violationUser,
          points: violationPoints,
          reason: violationReason.trim(),
          ...(violationReservation.trim()
            ? { reservation_id: violationReservation.trim() }
            : {}),
        }),
      });
      // The picker's points move with the record just added.
      if (selectedViolationUser?.violation_points !== undefined)
        selectedViolationUser = {
          ...selectedViolationUser,
          violation_points:
            selectedViolationUser.violation_points + (violationPoints ?? 0),
        };
      violationReason = "";
      violationReservation = "";
      linkedRecord = null;
      violationOffset = 0;
      await load(true);
      done("違規已記錄；有效違規達 3 點的帳號會自動停權。");
    } catch (cause) {
      modalError = message(cause);
    } finally {
      busy = "";
    }
  }
  async function resolve(id: string) {
    busy = id;
    modalError = "";
    try {
      await api(`/admin/violations/${id}`, {
        method: "PATCH",
        body: json({ resolved: true }),
      });
      await load(true);
      done("違規已結案。確認有效違規點數後，可至使用者頁恢復帳號。");
    } catch (cause) {
      modalError = message(cause);
    } finally {
      busy = "";
    }
  }
  async function updateRoomAvailability(room: ManagedRoom) {
    busy = room.id;
    modalError = "";
    try {
      const updated = await api<Pick<Room, "id" | "active">>(
        `/admin/rooms/${room.id}/availability`,
        { method: "PATCH", body: json({ active: !room.active }) },
      );
      rooms = rooms.map((item) =>
        item.id === updated.id ? { ...item, active: updated.active } : item,
      );
      await load(true);
      done(updated.active ? "教室已恢復借用。" : "教室已暫停借用。");
    } catch (cause) {
      modalError = message(cause);
    } finally {
      busy = "";
    }
  }

  function runConfirm() {
    if (!confirm) return;
    if (confirm.kind === "status")
      void updateStatus(confirm.record, confirm.action);
    else if (confirm.kind === "suspend") void suspend(confirm.user);
    else if (confirm.kind === "resolve") void resolve(confirm.violation.id);
    else if (confirm.kind === "violation") void addViolation();
    else void updateRoomAvailability(confirm.room);
  }

  const day = (iso: string) => dateInput(new Date(iso));
  const conflictText = (c: Conflict) =>
    `${c.user_name || "借用人"} ${formatTime(c.starts_at)}–${formatTime(c.ends_at)}`;
  const userName = (id: string) =>
    violationChoices.find((user) => user.id === id)?.name ?? id;
  const borrowerLabel = (user: Profile) =>
    user.institutional_id
      ? `${user.name}・${user.institutional_id}`
      : user.name;
  const modal = $derived.by(() => {
    if (!confirm)
      return { title: "", label: "確認", variant: "board" as const };
    if (confirm.kind === "status") {
      const { action } = confirm;
      return {
        title: `${action.label}這筆申請？`,
        label: action.next === "rejected" ? "確認拒絕" : `確認${action.label}`,
        variant:
          action.variant === "danger"
            ? ("danger" as const)
            : ("board" as const),
      };
    }
    if (confirm.kind === "suspend")
      return confirm.user.suspended
        ? {
            title: "恢復這個帳號？",
            label: "恢復帳號",
            variant: "board" as const,
          }
        : {
            title: "停權這個帳號？",
            label: "確認停權",
            variant: "danger" as const,
          };
    if (confirm.kind === "resolve")
      return {
        title: "將這筆違規結案？",
        label: "確認結案",
        variant: "board" as const,
      };
    if (confirm.kind === "violation")
      return {
        title: "新增這筆違規？",
        label: "確認新增",
        variant: "danger" as const,
      };
    return confirm.room.active
      ? {
          title: "暫停這間教室的借用？",
          label: "確認暫停",
          variant: "danger" as const,
        }
      : {
          title: "恢復這間教室的借用？",
          label: "確認恢復",
          variant: "board" as const,
        };
  });
</script>

<!-- Above the table: size, waiting rows, count, page turns. Below it: the
     notes, and the count and page turns again for long pages. -->
{#snippet pagerTop()}
  {@render pill()}
  <Pager
    label={paging.label}
    sizes={PAGE_SIZES}
    onsize={setLimit}
    offset={paging.offset}
    {limit}
    total={paging.total}
    unit={paging.unit}
    disabled={paging.disabled}
    onpage={goPage}
  />
{/snippet}
<!-- 教室管理: page size and turns above the room table, turns again
     at its lower right. -->
{#snippet roomPager(top: boolean)}
  <Pager
    label={top ? "教室列表分頁" : "教室列表分頁（表格下方）"}
    sizes={top ? PAGE_SIZES : undefined}
    onsize={(size) => {
      roomLimit = size;
      roomOffset = 0;
    }}
    offset={roomPageOffset}
    limit={roomLimit}
    total={filteredManagedRooms.length}
    unit="間"
    disabled={!filteredManagedRooms.length}
    onpage={(delta) => (roomOffset = roomPageOffset + delta * roomLimit)}
  />
{/snippet}
{#snippet pagerFoot(note: string)}
  <div class="foot">
    {#if note}<p class="note">{note}</p>{/if}
    <Pager
      label="{paging.label}（表格下方）"
      offset={paging.offset}
      {limit}
      total={paging.total}
      unit={paging.unit}
      disabled={paging.disabled}
      onpage={goPage}
    />
  </div>
{/snippet}

<!-- Waiting rows: the pill lies in the pager row above the table and, as
     the table scrolls up, stays just under the page header. -->
{#snippet pill()}
  {#if pending}<div class="pill-slot">
      <UpdatePill count={pending.count} onapply={applyPending} />
    </div>{/if}
{/snippet}

{#snippet tableHead(columns: Column[])}
  <colgroup>
    {#each columns as column (column.label)}<col
        style:width={column.width}
      />{/each}
  </colgroup>
  <thead>
    <tr>
      {#each columns as column (column.label)}<th
          scope="col"
          class:num={column.num}>{column.label}</th
        >{/each}
    </tr>
  </thead>
{/snippet}

<svelte:head><title>管理後台 | 海大教室借用平台</title></svelte:head>

<PageTitle eyebrow="ADMIN・管理後台" title="借用管理" />

<div class="page">
  {#if !$profile && !loading}
    <EmptyState
      icon="shield"
      title="請登入管理員帳號"
      body="此頁面僅供授權的系統管理員使用。"
    >
      {#snippet actions()}<Button variant="primary" href="/login"
          >前往登入</Button
        >{/snippet}
    </EmptyState>
  {:else if $profile && $profile.role !== "admin"}
    <EmptyState
      icon="shield"
      title="你沒有管理後台的存取權限"
      body="若需要管理權限，請聯絡系統管理員。"
    >
      {#snippet actions()}<Button variant="primary" href="/"
          >返回教室查詢</Button
        >{/snippet}
    </EmptyState>
  {:else}
    <Tabs
      label="管理項目"
      {tabs}
      bind:value={
        () => tab,
        (next) => {
          // An unsaved floor plan asks before its tab goes away.
          const go = () => {
            tab = next;
            changeTab();
          };
          if (tab === "plans" && next !== tab && floorPlans)
            floorPlans.leave(go);
          else go();
        }
      }
    />

    {#if listsRecords(tab)}
      <div class="reservation-toolbar" class:with-batch={tab === "pending"}>
        <ReservationRoomFilterForm
          filters={roomFilters}
          {buildings}
          rooms={buildingRooms}
          extraActive={tab === "records"
            ? !!filterStatus
            : tab === "keys"
              ? !!keyState || keyScope !== "today"
              : !!reviewCheck}
          onapply={applyRoomFilters}
          onclear={clearActiveFilters}
        >
          {#snippet controls()}
            {#if tab === "pending"}
              <div class="status-filter">
                <Select
                  label="檢查"
                  options={reviewCheckOptions}
                  bind:value={reviewCheck}
                  onchange={applyStatusFilters}
                />
              </div>
            {:else if tab === "records"}
              <div class="status-filter">
                <Select
                  label="借用狀態"
                  options={statusOptions}
                  bind:value={filterStatus}
                  onchange={applyStatusFilters}
                />
              </div>
            {:else if tab === "keys"}
              <div class="status-filter">
                <Select
                  label="鑰匙範圍"
                  options={keyScopes}
                  bind:value={keyScope}
                  onchange={applyStatusFilters}
                />
              </div>
              <div class="status-filter">
                <Select
                  label="鑰匙狀態"
                  options={keyStateOptions}
                  bind:value={keyState}
                  onchange={applyStatusFilters}
                />
              </div>
            {/if}
          {/snippet}
        </ReservationRoomFilterForm>
        {#if tab === "pending"}
          <div class="batch-action">
            <Button
              variant="board"
              disabled={loading || filtering || !!filterError || !!error}
              onclick={() => (batchPickerOpen = true)}>批次審核</Button
            >
          </div>
        {/if}
      </div>
      {#if filterError}
        <div class="filter-error" role="alert">
          <span>篩選未更新。{filterError}</span>
          <Button size="sm" onclick={reloadReservationFilters}>重試篩選</Button>
        </div>
      {/if}
    {/if}

    {#if listsRecords(tab)}
      {#if loading}
        <div class="paged" class:turning aria-busy={filtering}>
          <PagerBone />
          <LoadingShape
            kind="table"
            count={skeletonRows(
              limit,
              paging.total,
              paging.offset,
              fitRows("table"),
            )}
            headers={recordColumns}
            label="正在載入借用紀錄"
          />
          <PagerBone sizes={false} />
        </div>
      {:else if error}
        {@render loadError()}
      {:else if records.length}
        <div class="paged" class:turning aria-busy={filtering}>
          {@render pagerTop()}
          <div class="table-surface">
            <div class="table-wrap">
              <table class:wide={tab === "pending"}>
                {@render tableHead(recordColumns)}
                <tbody use:motion={{ kind: "results", key: tab }}>
                  {#each records as record (record.id)}
                    {@const lamp = lampForReservation(record, now)}
                    {@const note = latestReply(record)}
                    {@const actions = actionsFor(record, tab)}
                    <!-- A row opens its detail sheet on click; keyboard users
                       get the same from the name button in its first cell. -->
                    <!-- svelte-ignore a11y_click_events_have_key_events, a11y_no_noninteractive_element_interactions -->
                    <tr
                      data-motion="item"
                      class="clickable"
                      class:urgent={tab === "pending" &&
                        record.urgent &&
                        record.mode !== "immediate"}
                      class:immediate={tab === "pending" &&
                        record.mode === "immediate"}
                      out:leaveRow
                      animate:flip={closeRows()}
                      onclick={() => showDetail(record)}
                    >
                      <th scope="row">
                        <button
                          type="button"
                          class="line open"
                          aria-haspopup="dialog"
                          onclick={(event) => {
                            event.stopPropagation();
                            showDetail(record);
                          }}><b>{record.user_name || record.user_id}</b></button
                        >
                        <span class="sub mono">{record.id.slice(0, 8)}</span>
                      </th>
                      <td>
                        <span class="line"
                          ><b>{record.room_name || "教室借用"}</b></span
                        >
                      </td>
                      <td>
                        <span class="line figure t"
                          >{formatTime(record.starts_at)}–{formatTime(
                            record.ends_at,
                          )}</span
                        >
                        <span class="sub"
                          >{shortDate(
                            day(record.starts_at),
                          )}{#if tab === "pending" && record.mode === "immediate"}<span
                              class="immediate-chip"
                              use:tooltip={"開始後 15 分鐘內未核准會自動取消"}
                              >即時</span
                            >{:else if tab === "pending" && record.urgent}<span
                              class="urgent-chip"
                              use:tooltip={"下一個上班日結束前開始"}>近期</span
                            >{/if}</span
                        >
                      </td>
                      {#if tab !== "keys"}
                        <td>
                          <span class="line figure t"
                            >{formatTime(record.created_at)}</span
                          >
                          <span class="sub"
                            >{shortDate(day(record.created_at))}</span
                          >
                        </td>
                      {/if}
                      <td class="num">
                        <span class="line figure t">{record.attendees}</span>
                      </td>
                      {#if tab !== "keys"}
                        <td>
                          <span class="line">{record.purpose}</span>
                          {#if note}<span class="sub">{note}</span>{/if}
                        </td>
                      {/if}
                      <td>
                        <span class="line box">
                          {#if tab === "pending"}
                            {@const held = heldConflicts(record).length}
                            {@const waiting = waitingConflicts(record).length}
                            {#if isExpired(record, now)}
                              <Light tone="off" label="已逾期" size="sm" />
                            {:else if held}
                              <Light
                                tone="busy"
                                label="與已核准借用衝突"
                                size="sm"
                              />
                            {:else if waiting}
                              <Light
                                tone="wait"
                                label="與 {waiting} 筆審核中重疊"
                                size="sm"
                              />
                            {:else}
                              <Light tone="ok" label="無衝突" size="sm" />
                            {/if}
                          {:else}
                            <Light
                              tone={lamp.tone}
                              label={lamp.label}
                              pulse={lamp.pulse}
                              size="sm"
                            />
                          {/if}
                        </span>
                        {#if tab !== "pending" && lamp.detail}<span class="sub"
                            >{lamp.detail}</span
                          >{/if}
                      </td>
                      {#if tab !== "records"}
                        <!-- svelte-ignore a11y_click_events_have_key_events, a11y_no_noninteractive_element_interactions -->
                        <td onclick={(event) => event.stopPropagation()}>
                          <div class="line box actions">
                            {#each actions as action (action.next)}
                              {@const blocked = blockedReason(
                                record,
                                action,
                                now,
                              )}
                              <span use:tooltip={blocked}>
                                <Button
                                  variant={action.variant}
                                  size="sm"
                                  disabled={busy === record.id || !!blocked}
                                  onclick={() => openAction(record, action)}
                                  >{action.label}</Button
                                >
                              </span>
                            {/each}
                            {#if tab === "keys" && isOverdue(record, now)}
                              <Button
                                variant="danger"
                                size="sm"
                                onclick={() => recordViolation(record)}
                                >記錄違規</Button
                              >
                            {:else if !actions.length}
                              <span class="dash">—</span>
                            {/if}
                          </div>
                        </td>
                      {/if}
                    </tr>
                  {/each}
                </tbody>
              </table>
            </div>
            {#if filtering}<RefreshVeil />{/if}
          </div>
          {@render pagerFoot(
            tab === "pending"
              ? "「即時」借用排最前面（開始後 15 分鐘內未核准會自動取消），其次是「近期」（下一個上班日結束前開始）；同一類依登記時間，先到先審。點一列可比較重疊的申請。"
              : tab === "keys"
                ? keyScope === "today"
                  ? "依借用開始時間排序。「今天」列出今天開始的借用與所有尚未歸還的鑰匙。"
                  : "依借用開始時間排序：尚未結束的已核准借用與所有尚未歸還的鑰匙。"
                : "",
          )}
        </div>
      {:else}
        <EmptyState
          icon="check"
          title={tab === "pending"
            ? "目前沒有待審申請"
            : tab === "keys"
              ? keyScope === "today"
                ? "今天沒有要交付或收回的鑰匙"
                : "目前沒有要交付或收回的鑰匙"
              : "沒有符合條件的借用紀錄"}
          body="新的借用申請會顯示在「借用審核」。"
        />
      {/if}
    {:else if tab === "users" && loading}
      <div class="paged" class:turning>
        <PagerBone />
        <LoadingShape
          kind="table"
          count={skeletonRows(
            limit,
            paging.total,
            paging.offset,
            fitRows("table"),
          )}
          headers={userColumns}
          actions={1}
          label="正在載入使用者"
        />
        <PagerBone sizes={false} />
      </div>
    {:else if tab === "users" && error}
      {@render loadError()}
    {:else if tab === "users"}
      <div class="paged" class:turning>
        {@render pagerTop()}
        <div class="table-wrap">
          <table>
            {@render tableHead(userColumns)}
            <tbody use:motion={{ kind: "results", key: tab }}>
              {#each users as user (user.id)}
                <tr data-motion="item" out:leaveRow animate:flip={closeRows()}>
                  <th scope="row">
                    <span class="line box"
                      ><b class="clip" use:tooltipIfClipped={user.name}
                        >{user.name}</b
                      ><span class="role"
                        >{user.role === "admin" ? "管理員" : "借用人"}</span
                      ></span
                    >
                  </th>
                  <td>
                    <span class="line" use:tooltipIfClipped={user.department}
                      >{user.department}</span
                    >
                    <span class="sub figure">{user.institutional_id}</span>
                  </td>
                  <td>
                    <span class="line" use:tooltipIfClipped={user.email}
                      >{user.email}</span
                    >
                    <span class="sub">{user.phone}</span>
                  </td>
                  <td>
                    <span class="line box points"
                      >{#if user.role === "admin"}<span class="muted">—</span
                        >{:else}<PointsMeter
                          points={user.violation_points ?? 0}
                          size="sm"
                          label="{user.name} 的違規點數"
                        /><b class="figure">{user.violation_points ?? 0}</b
                        >{/if}</span
                    >
                  </td>
                  <td>
                    <span class="line box"
                      ><Light
                        tone={user.verified ? "ok" : "wait"}
                        label={user.verified ? "已驗證" : "未驗證"}
                        size="sm"
                      /></span
                    >
                  </td>
                  <td>
                    <span class="line box"
                      ><Light
                        tone={user.suspended ? "busy" : "ok"}
                        label={user.suspended ? "已停權" : "正常"}
                        size="sm"
                      /></span
                    >
                  </td>
                  <td>
                    <div class="line box actions">
                      <Button
                        variant={user.suspended ? "board" : "secondary"}
                        size="sm"
                        disabled={busy === user.id || user.id === $profile?.id}
                        onclick={() => ask({ kind: "suspend", user })}
                        >{user.suspended ? "恢復帳號" : "停權帳號"}</Button
                      >
                    </div>
                  </td>
                </tr>
              {/each}
            </tbody>
          </table>
        </div>
        {@render pagerFoot("")}
      </div>
    {:else if tab === "violations"}
      <section class="card" aria-labelledby="violation-form-title">
        <div class="card-head">
          <div>
            <span class="eyebrow">RECORD・記錄違規</span>
            <h2 id="violation-form-title">記錄違規</h2>
          </div>
          <p class="note">
            有效違規達 3 點時自動停權；結案後可由管理員恢復帳號。
          </p>
        </div>
        <form
          class="form violation-form"
          use:checks={{ extra: violationProblems }}
          onsubmit={(event) => {
            event.preventDefault();
            reviewViolation();
          }}
        >
          <div class="row3">
            <Select
              label="違規借用人"
              placeholder="搜尋並選擇借用人"
              searchable
              searchPlaceholder="姓名、學號、email 或系所"
              onsearch={searchBorrowers}
              searching={searchingBorrowers}
              emptyText="目前沒有可記錄違規的借用人"
              options={violationChoices.map((user) => ({
                value: user.id,
                label: borrowerLabel(user),
                hint: user.department,
              }))}
              bind:value={violationUser}
              hint={pointsAfter === undefined
                ? "只列借用人；管理員帳號不能記錄違規。"
                : `目前 ${pointsNow} / 3 點，記點後 ${pointsAfter} / 3 點${pointsAfter >= 3 ? "，將自動停權" : ""}`}
              error={borrowerError}
              onchange={(id) => {
                selectedViolationUser =
                  violationChoices.find((user) => user.id === id) ?? null;
                violationProblems();
              }}
            />
            <Field label="本次記點" figure>
              <Stepper
                bind:value={violationPoints}
                name="本次記點"
                unit="點"
                min={1}
                max={3}
                required
              />
            </Field>
            <Field
              label="關聯借用編號（選填）"
              hint={linkedRecord && linkedRecord.id === violationReservation
                ? `${linkedRecord.room_name || "教室借用"}・${shortDate(day(linkedRecord.starts_at))} ${formatTime(linkedRecord.starts_at)}–${formatTime(linkedRecord.ends_at)}`
                : undefined}
            >
              <input
                bind:value={violationReservation}
                placeholder="借用紀錄 UUID"
              />
            </Field>
          </div>
          <Field
            label="違規原因"
            count={{ length: violationReason.length, max: 500 }}
          >
            <textarea
              bind:value={violationReason}
              rows="3"
              maxlength="500"
              required
              placeholder="例如：未依時歸還鑰匙"></textarea>
          </Field>
          <div>
            <Button
              variant="danger"
              type="submit"
              disabled={busy === "violation" || loading}>新增違規</Button
            >
          </div>
        </form>
      </section>

      {#if loading}
        <div class="paged" class:turning>
          <PagerBone />
          <LoadingShape
            kind="table"
            count={skeletonRows(
              limit,
              paging.total,
              paging.offset,
              fitRows("table"),
            )}
            headers={violationColumns}
            actions={1}
            label="正在載入違規紀錄"
          />
          <PagerBone sizes={false} />
        </div>
      {:else if error}
        {@render loadError()}
      {:else if violations.length}
        <div class="paged" class:turning>
          {@render pagerTop()}
          <div class="table-wrap">
            <table>
              {@render tableHead(violationColumns)}
              <tbody use:motion={{ kind: "results", key: tab }}>
                {#each violations as violation (violation.id)}
                  {@const who =
                    violation.user_name ||
                    users.find((user) => user.id === violation.user_id)?.name ||
                    violation.user_id}
                  <tr
                    data-motion="item"
                    out:leaveRow
                    animate:flip={closeRows()}
                  >
                    <th scope="row">
                      <span class="line" use:tooltipIfClipped={who}
                        ><b>{who}</b></span
                      >
                      {#if violation.institutional_id}<span class="sub figure"
                          >{violation.institutional_id}</span
                        >{/if}
                    </th>
                    <td class="num">
                      <span class="line figure t">+{violation.points}</span>
                    </td>
                    <td>
                      <span class="line" use:tooltipIfClipped={violation.reason}
                        >{violation.reason}</span
                      >
                    </td>
                    <td>
                      <span class="line"
                        >{formatDateTime(violation.created_at)}</span
                      >
                    </td>
                    <td>
                      <span class="line box"
                        ><Light
                          tone={violation.resolved ? "off" : "wait"}
                          label={violation.resolved ? "已結案" : "未結案"}
                          size="sm"
                        /></span
                      >
                    </td>
                    <td>
                      <div class="line box actions">
                        {#if !violation.resolved}
                          <Button
                            variant="secondary"
                            size="sm"
                            disabled={busy === violation.id}
                            onclick={() => ask({ kind: "resolve", violation })}
                            >違規結案</Button
                          >
                        {:else}<span class="dash">—</span>{/if}
                      </div>
                    </td>
                  </tr>
                {/each}
              </tbody>
            </table>
          </div>
          {@render pagerFoot("")}
        </div>
      {:else}
        <EmptyState
          icon="list"
          title="目前沒有違規紀錄"
          body="新增的違規及結案情況會保存在這裡。"
        />
      {/if}
    {:else if tab === "plans"}
      <FloorPlans
        bind:this={floorPlans}
        {rooms}
        onroomcreated={(room) => {
          // Listed at once, so reopening the editor offers it; then synced.
          if (!rooms.some((item) => item.code === room.code))
            rooms = [...rooms, { ...room, outstanding_reservations: 0 }];
          void load(true);
        }}
      />
    {:else if tab === "maps"}
      <RoomClosures {rooms} />
      <div class="room-toolbar">
        <ReservationRoomFilterForm
          filters={managedRoomFilters}
          buildings={managedRoomBuildings}
          {rooms}
          disabled={!rooms.length}
          onapply={(filters) => {
            managedRoomFilters = filters;
            roomOffset = 0;
          }}
        />
        <div class="room-actions">
          <CourseScheduleSync bind:report={syncReport} />
          <RoomCreate
            {rooms}
            disabled={loading && !rooms.length}
            oncreated={() => load(true)}
          />
        </div>
      </div>
      {#if syncReport}
        <div class="sync-report" role="status">
          <p>{syncReport}</p>
          <button
            type="button"
            aria-label="關閉同步結果"
            onclick={() => (syncReport = "")}>×</button
          >
        </div>
      {/if}
      {@render roomPager(true)}
      {#if error}
        {@render loadError()}
      {:else if loading && !rooms.length}
        <LoadingShape
          kind="table"
          count={4}
          headers={roomColumns}
          actions={2}
          label="正在載入教室"
        />
      {:else if !rooms.length}
        <EmptyState icon="list" title="目前沒有教室資料" />
      {:else if !filteredManagedRooms.length}
        <EmptyState icon="search" title="找不到符合篩選條件的教室" />
      {:else}
        <div class="table-wrap">
          <table class="room-table" aria-label="教室管理列表">
            {@render tableHead(roomColumns)}
            <tbody use:motion={{ kind: "results", key: tab }}>
              {#each pagedManagedRooms as room (room.id)}
                <tr data-motion="item">
                  <th scope="row">
                    <b class="line">{room.name}</b>
                    <span class="sub">{room.building}・{room.code}</span>
                  </th>
                  <td>
                    <span class="line box">
                      <Light
                        tone={room.active ? "ok" : "off"}
                        label={room.active ? "開放借用" : "暫停借用"}
                        size="sm"
                      />
                    </span>
                  </td>
                  <td>
                    <div class="line box actions">
                      <Button
                        size="sm"
                        variant={room.active ? "danger" : "board"}
                        disabled={busy !== ""}
                        onclick={() => ask({ kind: "room-availability", room })}
                        >{room.active ? "暫停借用" : "恢復借用"}</Button
                      >
                    </div>
                  </td>
                </tr>
              {/each}
            </tbody>
          </table>
        </div>
        <div class="foot">{@render roomPager(false)}</div>
      {/if}
    {/if}
  {/if}
</div>

{#snippet confirmSummary()}
  {#if confirm?.kind === "status"}
    {@const record = confirm.record}
    <p class="sum">
      <b>{record.room_name || "教室借用"}</b>・<b class="figure"
        >{formatTime(record.starts_at)}–{formatTime(record.ends_at)}</b
      >
    </p>
    <p class="sum">
      {shortDate(day(record.starts_at))}・申請人
      <b>{record.user_name || record.user_id}</b>
    </p>
    <p class="sum"><b class="figure">{record.attendees}</b> 人・借用事由</p>
    <p class="sum purpose-box">{record.purpose}</p>
    <p class="sum">登記於 {formatDateTime(record.created_at)}</p>
    {#if confirm.action.next !== "approved" && record.conflicts?.length}<p
        class="sum warn"
      >
        與 {record.conflicts.length} 筆借用時段重疊。
      </p>{/if}
  {:else if confirm?.kind === "suspend"}
    <p class="sum"><b>{confirm.user.name}</b>・{confirm.user.department}</p>
    <p class="sum">
      {confirm.user.email}・<span class="figure"
        >{confirm.user.institutional_id}</span
      >
    </p>
  {:else if confirm?.kind === "resolve"}
    <p class="sum">
      <b>{confirm.violation.user_name || confirm.violation.user_id}</b>・<b
        class="figure">{confirm.violation.points}</b
      > 點
    </p>
    <p class="sum">{confirm.violation.reason}</p>
  {:else if confirm?.kind === "violation"}
    <p class="sum">
      <b>{userName(violationUser)}</b>・本次記
      <b class="figure">{violationPoints}</b> 點
    </p>
    {#if pointsAfter !== undefined}<p
        class="sum"
        class:alarm={pointsAfter >= 3}
      >
        有效點數 {pointsNow} → <b class="figure">{pointsAfter}</b> / 3 點{pointsAfter >=
        3
          ? "，送出後帳號將自動停權"
          : ""}
      </p>{/if}
    <p class="sum">{violationReason.trim() || "（未填原因）"}</p>
    {#if violationReservation.trim()}<p class="sum">
        關聯借用：<span class="mono">{violationReservation.trim()}</span>
      </p>{/if}
  {:else if confirm?.kind === "room-availability"}
    <p class="sum"><b>{confirm.room.code}・{confirm.room.name}</b></p>
    {#if confirm.room.active && confirm.room.outstanding_reservations > 0}
      <p class="sum warn">
        目前有 {confirm.room.outstanding_reservations} 筆已核准或借用中的紀錄，仍可照原流程處理。
      </p>
    {/if}
  {/if}
{/snippet}

{#snippet loadError()}
  <EmptyState
    icon="shield"
    tone="error"
    title="目前無法載入管理資料"
    body={error}
  >
    {#snippet actions()}<Button variant="primary" onclick={() => load()}
        >重新載入</Button
      >{/snippet}
  </EmptyState>
{/snippet}

<ConfirmModal
  bind:open={detailOpen}
  eyebrow="RESERVATION・借用詳情"
  title={detail?.room_name || "教室借用"}
  cancelLabel="關閉"
  wide
>
  {#if detail && tab === "pending" && detail.status === "pending" && detail.conflicts?.length}
    <ReviewBoard record={detail} bind:rejectIds />
  {:else if detail}<ReservationDetail
      record={detail}
      admin
      keys={tab === "keys"}
    />{/if}
  {#snippet actions()}
    {#if detail}
      {@const record = detail}
      <!-- 借用紀錄: any booking (e.g. damage found after the return);
           鑰匙: a key overdue. Review has no violations. -->
      {#if tab === "records" || (tab === "keys" && isOverdue(record, now))}
        <Button variant="danger" onclick={() => recordViolation(record)}
          >記錄違規</Button
        >
      {/if}
      {#each actionsFor(record, tab) as action (action.next)}
        <Button
          variant={action.variant}
          disabled={busy === record.id || !!blockedReason(record, action, now)}
          onclick={() => {
            detailOpen = false;
            // The ticks made on the board carry over to the confirmation.
            ask({ kind: "status", record, action }, true);
          }}>{action.label}</Button
        >
      {/each}
    {/if}
  {/snippet}
</ConfirmModal>

<ConfirmModal
  bind:open={confirmOpen}
  eyebrow="REVIEW・確認"
  title={modal.title}
  summary={confirmSummary}
  confirmLabel={modal.label}
  confirmVariant={modal.variant}
  confirmDisabled={confirm?.kind === "status" &&
    ((confirm.action.next === "rejected" && !reason.trim()) ||
      (confirm.action.next === "approved" &&
        heldConflicts(confirm.record).length > 0))}
  busy={busy !== ""}
  cancelLabel="返回"
  onconfirm={runConfirm}
>
  {#if confirm?.kind === "status"}
    {#if confirm.action.next === "rejected"}
      <div class="presets" role="group" aria-label="常用拒絕原因">
        {#each rejectReasons as preset (preset)}
          <button
            type="button"
            class="preset"
            class:on={reason === preset}
            onclick={() => (reason = preset)}>{preset}</button
          >
        {/each}
      </div>
      <Field
        label="拒絕原因（必填，會通知申請人）"
        count={{ length: reason.length, max: 500 }}
      >
        <textarea
          rows="3"
          bind:value={reason}
          maxlength="500"
          placeholder="請說明無法核准的原因"></textarea>
      </Field>
    {:else}
      <Field
        label="操作說明（選填）"
        count={{ length: reason.length, max: 500 }}
      >
        <input bind:value={reason} maxlength="500" placeholder="備註操作原因" />
      </Field>
      {#if confirm.action.next === "approved"}
        {@const held = heldConflicts(confirm.record)}
        {@const waiting = waitingConflicts(confirm.record)}
        {#if held.length}
          <p class="sum warn">
            此時段已有核准借用（{held
              .map((c) => conflictText(c))
              .join("、")}），無法核准，請改為拒絕。
          </p>
        {:else if waiting.length}
          <div class="also-reject">
            {#if rejectIds.length}
              <p class="sum">
                將一併拒絕 <b>{rejectIds.length}</b> 筆：{waiting
                  .filter((c) => rejectIds.includes(c.id))
                  .map((c) => conflictText(c))
                  .join("、")}
              </p>
              <Field
                label="拒絕原因（會通知申請人）"
                count={{ length: rejectReason.length, max: 500 }}
              >
                <input bind:value={rejectReason} maxlength="500" />
              </Field>
            {:else}
              <p class="sum">
                重疊的 {waiting.length} 筆審核中申請保留，之後再處理。
              </p>
            {/if}
          </div>
        {/if}
      {/if}
    {/if}
  {:else if confirm?.kind === "suspend" && !confirm.user.suspended}
    <p class="modal-note">停權後，這個帳號的新借用申請會立即被阻擋。</p>
  {:else if confirm?.kind === "room-availability"}
    <p class="modal-note">
      {confirm.room.active
        ? "暫停後，教室會從公開查詢隱藏，停止受理新申請與核准。"
        : "恢復後，教室會重新出現在公開查詢，並可受理申請與核准。"}
    </p>
  {/if}
</ConfirmModal>

{#if batchPickerOpen}
  <BatchReviewPicker
    filters={roomFilters}
    {reviewCheck}
    onclose={() => (batchPickerOpen = false)}
    oncomplete={refreshAfterBatchReview}
  />
{/if}

<style>
  .reservation-toolbar {
    display: grid;
    align-items: end;
    gap: 12px;
  }
  .batch-action {
    white-space: nowrap;
  }
  /* 教室管理: filters and the two actions on one row, wrapping as the
     width runs out; the pages go on the line under it. */
  .room-toolbar {
    display: flex;
    flex-wrap: wrap;
    align-items: end;
    gap: 12px 16px;
  }
  .room-toolbar > :global(.room-filters) {
    flex: 0 1 auto;
  }
  .room-actions {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 10px;
    margin-left: auto;
  }
  .table-surface {
    position: relative;
    --refresh-veil-inset: 0;
  }
  @media (min-width: 761px) {
    .reservation-toolbar.with-batch {
      grid-template-columns: minmax(0, 1fr) auto;
    }
  }
  .page {
    display: flex;
    flex-direction: column;
    gap: 20px;
    margin-top: 24px;
  }
  .status-filter {
    flex: 0 1 120px;
    min-width: 114px;
  }
  .filter-error {
    display: flex;
    align-items: center;
    gap: 10px;
  }
  .note {
    margin: 0;
    font-size: 13px;
    color: var(--text-muted);
  }
  .sync-report {
    display: flex;
    gap: 12px;
    align-items: flex-start;
    padding: 12px 12px 12px 16px;
    border: var(--border) solid var(--board);
    border-left-width: 6px;
    background: var(--paper);
  }
  .sync-report p {
    flex: 1;
    margin: 0;
    font-size: 15px;
    line-height: 1.6;
  }
  .sync-report button {
    flex: none;
    width: 32px;
    height: 32px;
    border: 0;
    background: none;
    color: var(--board);
    font-size: 22px;
    line-height: 1;
    cursor: pointer;
  }
  .sync-report button:hover {
    background: var(--gold-pale);
  }
  .sync-report button:focus-visible {
    outline: 3px solid var(--gold-line);
    outline-offset: -3px;
  }
  /* Pager, table, notes and the pager again, as one block: the pill's
     sticky range ends with the table. */
  .paged {
    display: flex;
    flex-direction: column;
    gap: 16px;
  }
  /* A page turn keeps the old rows until the new ones arrive; dimmed only
     if that takes a moment, so a quick turn does not flash. */
  .paged .table-wrap {
    transition: opacity 120ms ease;
  }
  .paged.turning .table-wrap {
    opacity: 0.55;
    transition-delay: 150ms;
  }
  /* Zero height (the gap after it is taken back): the pill lies over the
     pager's first line (44px high), centred, and while the table scrolls
     up it stays 20px under the page header. */
  .pill-slot {
    position: sticky;
    top: calc(var(--header-height) + 20px);
    z-index: 3;
    height: 0;
    margin-bottom: -16px;
    display: flex;
    justify-content: center;
    pointer-events: none;
  }
  .pill-slot > :global(.pill) {
    flex: none;
    transform: translateY(5px);
    pointer-events: auto;
  }
  .foot {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    justify-content: space-between;
    gap: 12px 24px;
  }
  .foot .note {
    flex: 1 1 280px;
    margin: 0;
  }
  .foot :global(.pager) {
    margin-left: auto;
  }
  .table-wrap {
    overflow-x: auto;
    overflow-y: hidden;
    background: var(--paper);
    border: var(--border) solid var(--board);
  }
  /* Fixed layout: widths come from the shared columns, not the content. */
  table {
    width: 100%;
    min-width: 960px;
    table-layout: fixed;
    border-collapse: collapse;
    font-size: 14px;
  }
  .room-table {
    min-width: 620px;
  }
  /* 借用審核 has eight columns and three buttons: wider before scrolling. */
  table.wide {
    min-width: 1100px;
  }
  thead th {
    padding: 10px 14px;
    background: var(--board);
    color: var(--paper);
    font-size: 13px;
    font-weight: 700;
    text-align: left;
    white-space: nowrap;
  }
  /* Every cell: a first line 36px high (a small button's height), content
     centred in it, so all first lines share one line across the row; then
     at most one muted second line. Rows are all the same height. */
  tbody th,
  td {
    height: var(--row-height);
    padding: 10px 14px;
    border-top: 1px solid var(--line);
    text-align: left;
    vertical-align: top;
  }
  .line {
    display: block;
    height: 36px;
    line-height: 36px;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  /* The purpose opens the detail sheet. */
  .line.open {
    width: fit-content;
    max-width: 100%;
    padding: 0;
    border: 0;
    background: transparent;
    color: inherit;
    font: inherit;
    text-align: left;
    cursor: pointer;
  }
  .line.open:hover {
    text-decoration: underline;
    text-underline-offset: 4px;
  }
  /* Hugs the text, not the whole 36px cell, so it never covers the line
     under it (focus comes back here when the sheet closes). */
  .line.open:focus-visible {
    outline: none;
    background: var(--gold-pale);
    text-decoration: underline 2px var(--gold-line);
    text-underline-offset: 4px;
  }
  /* Room on the left for the lamp's halo, which overflow would cut. */
  .line.box {
    display: flex;
    align-items: center;
    gap: 6px;
    margin-left: -4px;
    padding-left: 4px;
    line-height: 1.4;
  }
  tr.clickable {
    cursor: pointer;
  }
  .clip {
    min-width: 0;
    overflow: hidden;
    text-overflow: ellipsis;
  }
  .dash {
    color: var(--text-muted);
  }
  tbody th {
    font-weight: 400;
    white-space: nowrap;
  }
  tbody tr:hover {
    background: var(--sand);
  }
  /* Counts sit right, with room before the next column's text. */
  .num {
    text-align: right;
    padding-right: 28px;
  }
  .t {
    font-size: 19px;
    font-variant-numeric: tabular-nums;
  }
  /* Pulled up into the first line's spare space: the two lines read as
     one entry. */
  .sub {
    display: block;
    height: 18px;
    margin-top: -6px;
    font-size: 12px;
    line-height: 18px;
    color: var(--text-muted);
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  .mono {
    font-family: ui-monospace, "SF Mono", Menlo, monospace;
  }
  .role {
    display: inline-block;
    margin-left: 6px;
    padding: 0 6px;
    background: var(--sand-deep);
    font-size: 12px;
    font-weight: 700;
  }
  .actions {
    gap: 6px;
    overflow: visible;
  }
  .card {
    display: flex;
    flex-direction: column;
    gap: 16px;
    padding: 22px 24px;
    background: var(--paper);
    border: var(--border) solid var(--board);
  }
  .card-head {
    display: flex;
    flex-wrap: wrap;
    align-items: flex-end;
    justify-content: space-between;
    gap: 8px 24px;
  }
  h2 {
    margin: 0;
    font-size: 22px;
    font-weight: 900;
    line-height: 1.3;
    letter-spacing: 0;
  }
  .form {
    display: flex;
    flex-direction: column;
    gap: 18px;
  }
  .points {
    gap: 8px;
  }
  .muted {
    color: var(--text-muted);
  }
  .alarm {
    color: var(--danger);
    font-weight: 700;
  }
  .row3 {
    display: grid;
    grid-template-columns: minmax(0, 2fr) max-content minmax(0, 2fr);
    gap: 18px;
    align-items: start;
  }
  .sum {
    margin: 0;
    overflow-wrap: anywhere;
  }
  .sum .figure {
    font-size: 19px;
  }
  /* The whole purpose, wrapped; a long one scrolls inside its own box. */
  .purpose-box {
    box-sizing: content-box;
    max-height: calc(1.7em * 6);
    overflow-y: auto;
    margin-top: 4px;
    padding: 8px 10px;
    background: var(--paper);
    line-height: 1.7;
    white-space: pre-wrap;
  }
  .sum.warn {
    margin-top: 6px;
    color: var(--lamp-wait-text);
    font-weight: 700;
  }
  .presets {
    display: flex;
    flex-wrap: wrap;
    gap: 6px;
  }
  .preset {
    padding: 4px 10px;
    border: 1px solid var(--line-strong);
    border-radius: var(--radius);
    background: var(--paper);
    color: var(--text-soft);
    font: inherit;
    font-size: 13px;
    cursor: pointer;
  }
  .preset.on {
    border-color: var(--danger);
    background: var(--lamp-busy-halo);
    color: var(--lamp-busy-text);
    font-weight: 700;
  }
  /* Urgent requests: an orange edge and a 近期 chip, no extra row;
     immediate ones the same in red. */
  tr.urgent > th:first-child {
    box-shadow: inset 4px 0 0 var(--lamp-wait);
  }
  tr.immediate > th:first-child {
    box-shadow: inset 4px 0 0 var(--lamp-busy);
  }
  .immediate-chip {
    display: inline-block;
    margin-left: 6px;
    padding: 0 6px;
    border-radius: var(--radius);
    background: var(--lamp-busy-halo);
    color: var(--lamp-busy-text);
    font-size: 12px;
    font-weight: 700;
    line-height: 18px;
  }
  .urgent-chip {
    display: inline-block;
    margin-left: 6px;
    padding: 0 6px;
    border-radius: var(--radius);
    background: var(--lamp-wait-halo);
    color: var(--lamp-wait-text);
    font-size: 12px;
    font-weight: 700;
    line-height: 18px;
  }
  .also-reject {
    display: flex;
    flex-direction: column;
    gap: 8px;
    margin: 0;
    padding: 12px 14px;
    border: 1px solid var(--line-strong);
    border-radius: var(--radius);
  }
  .modal-note {
    margin: 0;
    font-size: 14px;
    color: var(--text-soft);
  }
  @media (max-width: 720px) {
    .row3 {
      grid-template-columns: minmax(0, 1fr);
    }
  }
  /* Phone: the pager's first line holds only 每頁; the pill sits on its
     right. */
  @media (max-width: 720px) {
    .pill-slot {
      justify-content: flex-end;
    }
  }
</style>
