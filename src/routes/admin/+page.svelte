<script lang="ts">
  import { onDestroy } from "svelte";
  import {
    api,
    initialize,
    profile,
    session,
    ready,
    json,
    message,
    refreshNotifications,
  } from "$lib/api";
  import { dateInput, formatDateTime, formatTime } from "$lib/time";
  import { borrowerOptions } from "$lib/borrower-options";
  import type {
    Reservation,
    Profile,
    Violation,
    Room,
    Collection,
    Status,
  } from "$lib/types";
  import Button from "$lib/ui/Button.svelte";
  import ConfirmModal from "$lib/ui/ConfirmModal.svelte";
  import EmptyState from "$lib/ui/EmptyState.svelte";
  import Field from "$lib/ui/Field.svelte";
  import Light from "$lib/ui/Light.svelte";
  import PageTitle from "$lib/ui/PageTitle.svelte";
  import type { Column } from "$lib/ui/columns";
  import { flip } from "svelte/animate";
  import { closeGap, leave, motion } from "$lib/motion";
  import Pager from "$lib/ui/Pager.svelte";
  import Select from "$lib/ui/Select.svelte";
  import Bone from "$lib/ui/Bone.svelte";
  import LoadingShape from "$lib/ui/LoadingShape.svelte";
  import Tabs from "$lib/ui/Tabs.svelte";
  import Toast from "$lib/ui/Toast.svelte";
  import { lampForStatus, lampText } from "$lib/ui/lamps";
  import { shortDate } from "$lib/ui/dates";
  import { overlappingIds } from "$lib/ui/overlaps";

  type Tab = "pending" | "records" | "users" | "violations" | "maps";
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
    | { kind: "map" };

  let tab = $state<Tab>("pending");
  // Fixed column widths shared by each table and its loading skeleton.
  const recordColumns: Column[] = $derived([
    { label: "申請人", width: "10%" },
    { label: "教室", width: "15%" },
    { label: "時段", width: "13%" },
    { label: "人數", width: "6%", num: true },
    { label: "借用事由", width: "19%" },
    { label: tab === "pending" ? "檢查" : "狀態", width: "13%" },
    { label: "操作", width: "24%" },
  ]);
  const userColumns: Column[] = [
    { label: "姓名", width: "17%" },
    { label: "系所・證號", width: "16%" },
    { label: "聯絡方式", width: "27%" },
    { label: "身分", width: "12%" },
    { label: "帳號", width: "12%" },
    { label: "操作", width: "16%" },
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
  let busy = $state("");
  let error = $state("");
  let success = $state("");
  let records = $state<Reservation[]>([]);
  let users = $state<Profile[]>([]);
  let violations = $state<Violation[]>([]);
  let rooms = $state<Room[]>([]);
  let recordTotal = $state(0);
  let userTotal = $state(0);
  let violationTotal = $state(0);
  let recordOffset = $state(0);
  let userOffset = $state(0);
  let violationOffset = $state(0);
  let filterStatus = $state("");
  let reason = $state("");
  let violationUser = $state("");
  let violationReservation = $state("");
  let violationPoints = $state(1);
  let violationReason = $state("");
  let selectedViolationUser = $state<Profile | null>(null);
  const violationChoices = $derived(
    borrowerOptions(users, selectedViolationUser),
  );
  let mapRoom = $state("");
  let file = $state<File | null>(null);
  let inputFile = $state<HTMLInputElement>();
  let confirm = $state<Confirm | null>(null);
  let confirmOpen = $state(false);
  let modalError = $state("");
  let toastTimer: ReturnType<typeof setTimeout> | undefined;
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

  const overlaps = $derived(
    tab === "pending" ? overlappingIds(records) : new Set<string>(),
  );
  const mapRoomInfo = $derived(rooms.find((room) => room.id === mapRoom));
  const rejectReasons = [
    "該時段已核准其他借用",
    "借用人數超過教室容量",
    "借用事由不明確，請補充後重新申請",
    "該時段教室另有安排",
  ];
  const tabs: { id: Tab; label: string }[] = [
    { id: "pending", label: "借用審核" },
    { id: "records", label: "借用紀錄・鑰匙" },
    { id: "users", label: "使用者" },
    { id: "violations", label: "違規紀錄" },
    { id: "maps", label: "教室圖資" },
  ];
  const statusOptions = [
    { value: "", label: "所有狀態" },
    { value: "pending", label: "審核中" },
    { value: "approved", label: "已核准" },
    { value: "checked_out", label: "使用中" },
    { value: "completed", label: "已歸還" },
    { value: "rejected", label: "已拒絕" },
    { value: "cancelled", label: "已取消" },
  ];
  const transitions: Record<Status, Action[]> = {
    pending: [
      { label: "核准", next: "approved", variant: "board" },
      { label: "拒絕", next: "rejected", variant: "danger" },
      { label: "取消借用", next: "cancelled", variant: "secondary" },
    ],
    approved: [
      { label: "交付鑰匙", next: "checked_out", variant: "board" },
      { label: "取消借用", next: "cancelled", variant: "secondary" },
    ],
    checked_out: [{ label: "記錄歸還", next: "completed", variant: "board" }],
    completed: [],
    cancelled: [],
    rejected: [],
  };

  onDestroy(() => {
    active = false;
    generation++;
    clearTimeout(toastTimer);
  });
  $effect(() => {
    if ($profile?.role === "admin") void load();
    else loading = !$ready;
  });

  function toast(text: string) {
    success = text;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => (success = ""), 5000);
  }

  // quiet: refresh after an action without swapping the table for bones.
  async function load(quiet = false) {
    if (!active) return;
    const current = ++generation;
    if (!quiet) loading = true;
    error = "";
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
      const valid = () =>
        active &&
        current === generation &&
        $session?.user.id === owner &&
        $profile?.role === "admin";
      if (tab === "pending" || tab === "records") {
        const params = new URLSearchParams({
          limit: String(limit),
          offset: String(recordOffset),
        });
        if (tab === "pending") params.set("status", "pending");
        else if (filterStatus) params.set("status", filterStatus);
        const result = await api<Collection<Reservation>>(
          `/reservations?${params}`,
        );
        if (!valid()) return;
        records = result.items;
        recordTotal = result.total ?? result.items.length;
      } else if (tab === "users") {
        const result = await api<Collection<Profile>>(
          `/admin/users?limit=${limit}&offset=${userOffset}`,
        );
        if (!valid()) return;
        users = result.items;
        userTotal = result.total ?? result.items.length;
      } else if (tab === "violations") {
        const [result, userResult] = await Promise.all([
          api<Collection<Violation>>(
            `/admin/violations?limit=${limit}&offset=${violationOffset}`,
          ),
          api<Collection<Profile>>(
            `/admin/users?limit=${limit}&offset=${userOffset}`,
          ),
        ]);
        if (!valid()) return;
        violations = result.items;
        violationTotal = result.total ?? result.items.length;
        users = userResult.items;
        userTotal = userResult.total ?? userResult.items.length;
        selectedViolationUser =
          users.find((user) => user.id === violationUser) ??
          selectedViolationUser;
      } else {
        const result = await api<Collection<Room>>("/rooms");
        if (!valid()) return;
        rooms = result.items;
        mapRoom ||= rooms[0]?.id || "";
      }
    } catch (cause) {
      if (active && current === generation) error = message(cause);
    } finally {
      if (active && current === generation) loading = false;
    }
  }

  function changeTab() {
    recordOffset = 0;
    userOffset = 0;
    violationOffset = 0;
    success = "";
    void load();
  }
  function ask(next: Confirm) {
    confirm = next;
    reason = "";
    modalError = "";
    confirmOpen = true;
  }
  function done(text: string) {
    confirmOpen = false;
    toast(text);
  }

  async function updateStatus(record: Reservation, action: Action) {
    if (action.next === "rejected" && !reason.trim()) {
      modalError = "拒絕申請時，請填寫原因。";
      return;
    }
    busy = record.id;
    modalError = "";
    try {
      const updated = await api<Reservation>(
        `/reservations/${record.id}/status`,
        {
          method: "PATCH",
          body: json({
            status: action.next,
            ...(reason.trim() ? { reason: reason.trim() } : {}),
          }),
        },
      );
      await load(true);
      await refreshNotifications();
      done(`借用紀錄已更新為「${lampText(lampForStatus(updated.status))}」。`);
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
  function reviewViolation() {
    error = "";
    if (!violationUser) {
      error = "請選擇違規借用人。";
      return;
    }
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
      violationReason = "";
      violationReservation = "";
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
  function reviewMap() {
    error = "";
    if (!file) return;
    if (
      !["image/png", "image/webp"].includes(file.type) ||
      file.size > 2 * 1024 * 1024
    ) {
      error = "請上傳 2 MB 以內的 PNG 或 WebP 圖檔。";
      return;
    }
    if (mapRoomInfo?.map_url) ask({ kind: "map" });
    else void uploadMap();
  }
  async function uploadMap() {
    if (!file) return;
    busy = "map";
    modalError = "";
    error = "";
    try {
      const form = new FormData();
      form.append("file", file);
      await api(`/admin/rooms/${mapRoom}/map`, { method: "POST", body: form });
      file = null;
      if (inputFile) inputFile.value = "";
      await load(true);
      done("教室圖資已上傳至受保護的儲存空間。");
    } catch (cause) {
      if (confirmOpen) modalError = message(cause);
      else error = message(cause);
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
    else void uploadMap();
  }

  const day = (iso: string) => dateInput(new Date(iso));
  const userName = (id: string) =>
    violationChoices.find((user) => user.id === id)?.name ?? id;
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
    return {
      title: "取代目前的教室圖資？",
      label: "確認上傳",
      variant: "board" as const,
    };
  });
</script>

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

<PageTitle eyebrow="ADMIN・管理後台" title="借用管理">
  {#snippet actions()}
    {#if $profile?.role === "admin"}<Button
        variant="secondary"
        onclick={() => load()}>重新整理</Button
      >{/if}
  {/snippet}
</PageTitle>

<div class="page">
  {#if error}<p class="flash" role="alert">{error}</p>{/if}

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
    <Tabs label="管理項目" {tabs} bind:value={tab} onchange={changeTab}>
      {#snippet end()}
        {#if tab === "records"}
          <span class="inline-filter"
            >狀態<Select
              label="借用狀態"
              options={statusOptions}
              bind:value={filterStatus}
              plain
              onchange={() => {
                recordOffset = 0;
                void load();
              }}
            /></span
          >
        {/if}
      {/snippet}
    </Tabs>

    {#if tab === "pending" || tab === "records"}
      {#if tab === "pending"}
        <div class="toolbar">
          <p class="note">
            依申請時間排序，先到先審。「檢查」只比對本頁列出的申請。
          </p>
        </div>
      {/if}
      {#if loading}
        <LoadingShape
          kind="table"
          count={4}
          headers={recordColumns}
          label="正在載入借用紀錄"
        />
      {:else if records.length}
        <div class="table-wrap">
          <table>
            {@render tableHead(recordColumns)}
            <tbody use:motion={{ kind: "results", key: tab }}>
              {#each records as record (record.id)}
                {@const lamp = lampForStatus(record.status)}
                <tr data-motion="item" out:leave animate:flip={closeGap()}>
                  <th scope="row">
                    <b>{record.user_name || record.user_id}</b>
                    <span class="sub mono" title="紀錄編號"
                      >{record.id.slice(0, 8)}</span
                    >
                  </th>
                  <td><b>{record.room_name || "教室借用"}</b></td>
                  <td>
                    <span class="figure t"
                      >{formatTime(record.starts_at)}–{formatTime(
                        record.ends_at,
                      )}</span
                    >
                    <span class="sub">{shortDate(day(record.starts_at))}</span>
                  </td>
                  <td class="num"
                    ><span class="figure t">{record.attendees}</span></td
                  >
                  <td class="purpose">
                    {record.purpose}
                    {#if record.decision_reason}<span class="sub"
                        >審核說明：{record.decision_reason}</span
                      >{/if}
                    {#if record.key_handed_at}<span class="sub"
                        >交付鑰匙：{formatDateTime(record.key_handed_at)}</span
                      >{/if}
                    {#if record.key_returned_at}<span class="sub"
                        >歸還鑰匙：{formatDateTime(
                          record.key_returned_at,
                        )}</span
                      >{/if}
                  </td>
                  <td>
                    {#if tab === "pending"}
                      {#if overlaps.has(record.id)}
                        <Light tone="wait" label="與其他申請重疊" size="sm" />
                      {:else}
                        <Light tone="ok" label="本頁無重疊" size="sm" />
                      {/if}
                    {:else}
                      <Light
                        tone={lamp.tone}
                        label={lamp.label}
                        detail={lamp.detail}
                        pulse={lamp.pulse}
                        size="sm"
                      />
                    {/if}
                  </td>
                  <td>
                    <div class="actions">
                      {#each transitions[record.status] as action (action.next)}
                        <Button
                          variant={action.variant}
                          size="sm"
                          disabled={busy === record.id}
                          onclick={() =>
                            ask({ kind: "status", record, action })}
                          >{action.label}</Button
                        >
                      {:else}
                        <span class="sub">—</span>
                      {/each}
                    </div>
                  </td>
                </tr>
              {/each}
            </tbody>
          </table>
        </div>
        <Pager
          label="借用紀錄分頁"
          sizes={PAGE_SIZES}
          onsize={setLimit}
          offset={recordOffset}
          {limit}
          total={recordTotal}
          onpage={(delta) => {
            recordOffset += delta * limit;
            void load();
          }}
        />
      {:else}
        <EmptyState
          icon="check"
          title={tab === "pending"
            ? "目前沒有待審申請"
            : "沒有符合條件的借用紀錄"}
          body="新的借用申請會顯示在「借用審核」。"
        />
      {/if}
    {:else if tab === "users" && loading}
      <LoadingShape
        kind="table"
        count={4}
        headers={userColumns}
        actions={1}
        label="正在載入使用者"
      />
    {:else if tab === "users"}
      <div class="table-wrap">
        <table>
          {@render tableHead(userColumns)}
          <tbody use:motion={{ kind: "results", key: tab }}>
            {#each users as user (user.id)}
              <tr data-motion="item" out:leave animate:flip={closeGap()}>
                <th scope="row">
                  <b>{user.name}</b>
                  <span class="role"
                    >{user.role === "admin" ? "管理員" : "借用人"}</span
                  >
                </th>
                <td
                  >{user.department}<span class="sub figure"
                    >{user.institutional_id}</span
                  ></td
                >
                <td>{user.email}<span class="sub">{user.phone}</span></td>
                <td
                  ><Light
                    tone={user.verified ? "ok" : "wait"}
                    label={user.verified ? "已驗證" : "未驗證"}
                    size="sm"
                  /></td
                >
                <td
                  ><Light
                    tone={user.suspended ? "busy" : "ok"}
                    label={user.suspended ? "已停權" : "正常"}
                    size="sm"
                  /></td
                >
                <td>
                  <Button
                    variant={user.suspended ? "board" : "secondary"}
                    size="sm"
                    disabled={busy === user.id || user.id === $profile?.id}
                    onclick={() => ask({ kind: "suspend", user })}
                    >{user.suspended ? "恢復帳號" : "停權帳號"}</Button
                  >
                </td>
              </tr>
            {/each}
          </tbody>
        </table>
      </div>
      <Pager
        label="使用者分頁"
        sizes={PAGE_SIZES}
        onsize={setLimit}
        offset={userOffset}
        {limit}
        total={userTotal}
        unit="人"
        onpage={(delta) => {
          userOffset += delta * limit;
          void load();
        }}
      />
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
          class="form"
          onsubmit={(event) => {
            event.preventDefault();
            reviewViolation();
          }}
        >
          <div class="row3">
            <div class="who">
              <Select
                loading={loading && !users.length}
                label="違規借用人"
                placeholder="請選擇使用者"
                options={violationChoices.map((user) => ({
                  value: user.id,
                  label: `${user.name}・${user.institutional_id}`,
                  hint:
                    user.id === violationUser &&
                    !users.some((current) => current.id === user.id)
                      ? "已選擇（不在本頁名單）"
                      : user.department,
                }))}
                bind:value={violationUser}
                hint="切換名單頁次時，已選擇的借用人會保留。"
                onchange={(id) =>
                  (selectedViolationUser =
                    violationChoices.find((user) => user.id === id) ?? null)}
              />
              {#if loading && !users.length}<Bone w={200} h={36} />{:else}<Pager
                  label="違規借用人名單分頁"
                  offset={userOffset}
                  {limit}
                  total={userTotal}
                  unit="人"
                  disabled={busy !== "" || loading}
                  onpage={(delta) => {
                    userOffset += delta * limit;
                    void load();
                  }}
                />{/if}
            </div>
            <Field label="違規點數" figure>
              <input
                type="number"
                bind:value={violationPoints}
                min="1"
                max="3"
                required
              />
            </Field>
            <Field label="關聯借用編號（選填）">
              <input
                bind:value={violationReservation}
                placeholder="借用紀錄 UUID"
              />
            </Field>
          </div>
          <Field label="違規原因">
            <textarea
              bind:value={violationReason}
              rows="2"
              minlength="2"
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
        <LoadingShape
          kind="table"
          count={3}
          headers={violationColumns}
          actions={1}
          label="正在載入違規紀錄"
        />
      {:else if violations.length}
        <div class="table-wrap">
          <table>
            {@render tableHead(violationColumns)}
            <tbody use:motion={{ kind: "results", key: tab }}>
              {#each violations as violation (violation.id)}
                <tr data-motion="item" out:leave animate:flip={closeGap()}>
                  <th scope="row">
                    <b
                      >{violation.user_name ||
                        users.find((user) => user.id === violation.user_id)
                          ?.name ||
                        violation.user_id}</b
                    >
                    {#if violation.institutional_id}<span class="sub figure"
                        >{violation.institutional_id}</span
                      >{/if}
                  </th>
                  <td class="num"
                    ><span class="figure t">{violation.points}</span></td
                  >
                  <td class="purpose">{violation.reason}</td>
                  <td>{formatDateTime(violation.created_at)}</td>
                  <td>
                    <Light
                      tone={violation.resolved ? "off" : "wait"}
                      label={violation.resolved ? "已結案" : "未結案"}
                      size="sm"
                    />
                  </td>
                  <td>
                    {#if !violation.resolved}
                      <Button
                        variant="secondary"
                        size="sm"
                        disabled={busy === violation.id}
                        onclick={() => ask({ kind: "resolve", violation })}
                        >違規結案</Button
                      >
                    {:else}<span class="sub">—</span>{/if}
                  </td>
                </tr>
              {/each}
            </tbody>
          </table>
        </div>
        <Pager
          label="違規紀錄分頁"
          sizes={PAGE_SIZES}
          onsize={setLimit}
          offset={violationOffset}
          {limit}
          total={violationTotal}
          disabled={busy !== ""}
          onpage={(delta) => {
            violationOffset += delta * limit;
            void load();
          }}
        />
      {:else}
        <EmptyState
          icon="list"
          title="目前沒有違規紀錄"
          body="新增的違規及結案情況會保存在這裡。"
        />
      {/if}
    {:else if tab === "maps"}
      <section class="card narrow" aria-labelledby="map-title">
        <span class="eyebrow">MAP・教室圖資</span>
        <h2 id="map-title">上傳教室位置圖</h2>
        <p class="note">
          使用經校方確認的平面圖。限 PNG 或 WebP、2 MB 以內，儲存在 Supabase
          的受保護空間。
        </p>
        <form
          class="form"
          onsubmit={(event) => {
            event.preventDefault();
            reviewMap();
          }}
        >
          <Select
            loading={loading && !rooms.length}
            label="教室"
            options={rooms.map((room) => ({
              value: room.id,
              label: `${room.code}・${room.name}`,
              hint: room.map_url ? "已設定圖資" : undefined,
            }))}
            bind:value={mapRoom}
          />
          <div class="file">
            <span class="field-label">教室圖資</span>
            <label class="drop">
              <input
                bind:this={inputFile}
                type="file"
                accept="image/png,image/webp"
                required
                onchange={(event) =>
                  (file = event.currentTarget.files?.[0] ?? null)}
              />
              <span class="drop-text"
                >{file ? file.name : "選擇 PNG 或 WebP 檔案"}</span
              >
              <span class="drop-btn">瀏覽…</span>
            </label>
          </div>
          {#if mapRoomInfo?.map_url}<p class="note warn">
              此教室已設定圖資；上傳後會取代目前圖檔。
            </p>{/if}
          <div>
            <Button
              variant="board"
              type="submit"
              disabled={!file || busy === "map" || loading}
              >{busy === "map" ? "正在上傳…" : "上傳圖資"}</Button
            >
          </div>
        </form>
      </section>
    {/if}
  {/if}
</div>

{#snippet confirmSummary()}
  {#if confirm?.kind === "status"}
    {@const record = confirm.record}
    <p class="line">
      <b>{record.room_name || "教室借用"}</b>・<b class="figure"
        >{formatTime(record.starts_at)}–{formatTime(record.ends_at)}</b
      >
    </p>
    <p class="line">
      {shortDate(day(record.starts_at))}・申請人
      <b>{record.user_name || record.user_id}</b>
    </p>
    <p class="line">
      {record.purpose}・<b class="figure">{record.attendees}</b> 人
    </p>
    {#if overlaps.has(record.id)}<p class="line warn">
        與本頁其他審核中申請時段重疊。
      </p>{/if}
  {:else if confirm?.kind === "suspend"}
    <p class="line"><b>{confirm.user.name}</b>・{confirm.user.department}</p>
    <p class="line">
      {confirm.user.email}・<span class="figure"
        >{confirm.user.institutional_id}</span
      >
    </p>
  {:else if confirm?.kind === "resolve"}
    <p class="line">
      <b>{confirm.violation.user_name || confirm.violation.user_id}</b>・<b
        class="figure">{confirm.violation.points}</b
      > 點
    </p>
    <p class="line">{confirm.violation.reason}</p>
  {:else if confirm?.kind === "violation"}
    <p class="line">
      <b>{userName(violationUser)}</b>・<b class="figure">{violationPoints}</b> 點
    </p>
    <p class="line">{violationReason.trim() || "（未填原因）"}</p>
    {#if violationReservation.trim()}<p class="line">
        關聯借用：<span class="mono">{violationReservation.trim()}</span>
      </p>{/if}
  {:else if confirm?.kind === "map"}
    <p class="line"><b>{mapRoomInfo?.code}・{mapRoomInfo?.name}</b></p>
    <p class="line">新檔案：{file?.name}</p>
  {/if}
{/snippet}

<ConfirmModal
  bind:open={confirmOpen}
  eyebrow="REVIEW・確認"
  title={modal.title}
  summary={confirmSummary}
  confirmLabel={modal.label}
  confirmVariant={modal.variant}
  confirmDisabled={confirm?.kind === "status" &&
    confirm.action.next === "rejected" &&
    !reason.trim()}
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
      <Field label="拒絕原因（必填，會通知申請人）">
        <textarea
          rows="3"
          bind:value={reason}
          maxlength="500"
          placeholder="請說明無法核准的原因"></textarea>
      </Field>
    {:else}
      <Field label="操作說明（選填）">
        <input bind:value={reason} maxlength="500" placeholder="備註操作原因" />
      </Field>
      {#if confirm.action.next === "approved"}<p class="modal-note">
          核准後時段即被占用，與此筆重疊的其他審核中申請需另外處理。
        </p>{/if}
    {/if}
  {:else if confirm?.kind === "suspend" && !confirm.user.suspended}
    <p class="modal-note">停權後，這個帳號的新借用申請會立即被阻擋。</p>
  {/if}
  {#if modalError}<p class="flash" role="alert">{modalError}</p>{/if}
</ConfirmModal>

{#if success}
  <Toast message={success} tone="ok" ondismiss={() => (success = "")} />
{/if}

<style>
  .page {
    display: flex;
    flex-direction: column;
    gap: 20px;
    margin-top: 24px;
  }
  .flash {
    margin: 0;
    padding: 10px 14px;
    background: var(--lamp-busy-halo);
    color: var(--lamp-busy-text);
    border-left: 4px solid var(--lamp-busy);
    font-weight: 700;
  }
  .toolbar {
    display: flex;
    align-items: flex-end;
    justify-content: space-between;
    gap: 12px;
  }
  .inline-filter {
    display: flex;
    align-items: center;
    gap: 10px;
    font-size: 14px;
    font-weight: 700;
  }
  /* The word beside it names the control; its own label is for readers. */
  .inline-filter :global(.field-label) {
    position: absolute;
    width: 1px;
    height: 1px;
    overflow: hidden;
    clip-path: inset(50%);
    white-space: nowrap;
  }
  .note {
    margin: 0;
    font-size: 13px;
    color: var(--text-muted);
  }
  .note.warn {
    color: var(--lamp-wait-text);
    font-weight: 700;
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
  thead th {
    padding: 10px 14px;
    background: var(--board);
    color: var(--paper);
    font-size: 13px;
    font-weight: 700;
    text-align: left;
    white-space: nowrap;
  }
  tbody th,
  td {
    padding: 12px 14px;
    overflow-wrap: anywhere;
    border-top: 1px solid var(--line);
    text-align: left;
    vertical-align: top;
  }
  tbody th {
    font-weight: 400;
    white-space: nowrap;
  }
  tbody tr:hover {
    background: var(--sand);
  }
  .num {
    text-align: right;
  }
  .t {
    font-size: 19px;
  }
  .sub {
    display: block;
    margin-top: 2px;
    font-size: 12px;
    color: var(--text-muted);
  }
  .mono {
    font-family: ui-monospace, "SF Mono", Menlo, monospace;
  }
  .purpose {
    min-width: 180px;
    max-width: 320px;
    overflow-wrap: anywhere;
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
    display: flex;
    flex-wrap: wrap;
    gap: 6px;
  }
  .card {
    display: flex;
    flex-direction: column;
    gap: 16px;
    padding: 22px 24px;
    background: var(--paper);
    border: var(--border) solid var(--board);
  }
  .card.narrow {
    max-width: 640px;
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
  .row3 {
    display: grid;
    grid-template-columns: minmax(0, 2fr) 140px minmax(0, 2fr);
    gap: 18px;
    align-items: start;
  }
  .who {
    display: flex;
    flex-direction: column;
    gap: 8px;
  }
  .who :global(.pager) {
    justify-content: flex-start;
    font-size: 13px;
  }
  .file {
    display: flex;
    flex-direction: column;
    gap: 6px;
  }
  .drop {
    position: relative;
    display: flex;
    align-items: center;
    gap: 12px;
    min-height: var(--control-height);
    padding: 4px 4px 4px 12px;
    border: var(--border) dashed var(--board);
    background: var(--sand);
    font-size: 14px;
    font-weight: 400;
    cursor: pointer;
  }
  .drop input {
    position: absolute;
    width: 1px;
    height: 1px;
    opacity: 0;
  }
  .drop:focus-within {
    outline: 3px solid var(--gold-line);
    outline-offset: 2px;
  }
  .drop-text {
    flex: 1;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  .drop-btn {
    padding: 6px 14px;
    background: var(--board);
    color: var(--paper);
    font-weight: 700;
  }
  .line {
    margin: 0;
  }
  .line .figure {
    font-size: 19px;
  }
  .line.warn {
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
  .modal-note {
    margin: 0;
    font-size: 14px;
    color: var(--text-soft);
  }
</style>
