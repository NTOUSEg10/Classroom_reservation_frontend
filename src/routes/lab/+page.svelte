<script lang="ts">
  import AppHeader from "$lib/ui/AppHeader.svelte";
  import Button from "$lib/ui/Button.svelte";
  import ConfirmModal from "$lib/ui/ConfirmModal.svelte";
  import DateStrip from "$lib/ui/DateStrip.svelte";
  import DayBar from "$lib/ui/DayBar.svelte";
  import DoorPlate from "$lib/ui/DoorPlate.svelte";
  import Field from "$lib/ui/Field.svelte";
  import Light from "$lib/ui/Light.svelte";
  import PageTitle from "$lib/ui/PageTitle.svelte";
  import Segmented from "$lib/ui/Segmented.svelte";
  import Select from "$lib/ui/Select.svelte";
  import LoadingShape from "$lib/ui/LoadingShape.svelte";
  import SlotPicker from "$lib/ui/SlotPicker.svelte";
  import Tabs from "$lib/ui/Tabs.svelte";
  import Toast from "$lib/ui/Toast.svelte";
  import ToggleChip from "$lib/ui/ToggleChip.svelte";
  import { lampForRoom, lampForStatus } from "$lib/ui/lamps";
  import { minutesOf, type Span, type Window } from "$lib/ui/slots";
  import type { Status } from "$lib/types";

  const statuses: Status[] = [
    "pending",
    "approved",
    "checked_out",
    "completed",
    "rejected",
    "cancelled",
  ];
  const days = [
    { value: "2026-12-16", weekday: "週三", day: "16" },
    { value: "2026-12-17", weekday: "週四", day: "17" },
    { value: "2026-12-18", weekday: "週五", day: "18" },
    { value: "2026-12-19", weekday: "週六", day: "19" },
    { value: "2026-12-20", weekday: "週日", day: "20" },
    { value: "2026-12-21", weekday: "週一", day: "21" },
    { value: "2026-12-22", weekday: "週二", day: "22" },
  ];
  const ranges = [
    { from: minutesOf("09:00"), to: minutesOf("11:00"), kind: "busy" as const },
    { from: minutesOf("13:00"), to: minutesOf("14:30"), kind: "wait" as const },
    { from: minutesOf("18:00"), to: minutesOf("20:00"), kind: "busy" as const },
  ];
  // Class-period style times: bookings start at x:10 / x:20, not half hours.
  const spans: Span[] = [
    { from: minutesOf("09:10"), to: minutesOf("11:00"), kind: "busy" },
    { from: minutesOf("13:20"), to: minutesOf("14:30"), kind: "pending" },
    { from: minutesOf("18:20"), to: minutesOf("20:10"), kind: "busy" },
  ];

  let date = $state("2026-12-16");
  let building = $state<"all" | "cs" | "ee">("all");
  let tab = $state<"pending" | "active" | "history">("pending");
  let projector = $state(true);
  let mic = $state(false);
  let picked = $state<Window | null>(null);
  let purpose = $state("");
  let people = $state(30);
  let selectBuilding = $state("cs");
  let selectFloor = $state<string | undefined>(undefined);

  let approveOpen = $state(false);
  let rejectOpen = $state(false);
  let reason = $state("");
  let busy = $state(false);
  let toast = $state<{ message: string; tone: "ok" | "busy" } | null>(null);

  function fakeSubmit(message: string, tone: "ok" | "busy", close: () => void) {
    busy = true;
    setTimeout(() => {
      busy = false;
      close();
      toast = { message, tone };
      setTimeout(() => (toast = null), 3200);
    }, 700);
  }
</script>

<svelte:head><title>UI Lab</title></svelte:head>

<div class="lab">
  <section>
    <h2 class="lab-h">AppHeader</h2>
    <div class="frame">
      <AppHeader
        path="/"
        signedIn
        isAdmin
        unread={3}
        userName="林同學"
        userRole="學生"
        onlogout={() => (toast = { message: "已登出（示範）", tone: "ok" })}
      />
    </div>
    <div class="frame">
      <AppHeader path="/login" signedIn={false} />
    </div>
  </section>

  <section>
    <h2 class="lab-h">PageTitle</h2>
    <PageTitle eyebrow="ROOM SEARCH・查詢教室" title="找一間空教室">
      {#snippet actions()}<Button variant="board">重新整理</Button>{/snippet}
    </PageTitle>
  </section>

  <section>
    <h2 class="lab-h">Button</h2>
    <div class="row">
      <Button variant="primary">送出申請</Button>
      <Button variant="secondary">查看詳情</Button>
      <Button variant="board">核准</Button>
      <Button variant="danger">拒絕</Button>
      <Button variant="ghost">取消</Button>
      <Button variant="primary" disabled>無法送出</Button>
      <Button variant="secondary" size="sm">小</Button>
      <Button variant="primary" size="lg">大按鈕</Button>
      <Button variant="secondary" href="/lab">連結</Button>
    </div>
  </section>

  <section>
    <h2 class="lab-h">Light</h2>
    <div class="row">
      {#each statuses as status (status)}
        {@const lamp = lampForStatus(status)}
        <Light
          tone={lamp.tone}
          label={lamp.label}
          detail={lamp.detail}
          pulse={lamp.pulse}
        />
      {/each}
    </div>
    <div class="row">
      {#each statuses as status (status)}
        {@const lamp = lampForStatus(status)}
        <Light
          tone={lamp.tone}
          label={lamp.label}
          detail={lamp.detail}
          size="sm"
        />
      {/each}
    </div>
  </section>

  <section>
    <h2 class="lab-h">Filters</h2>
    <div class="row">
      <DateStrip {days} bind:value={date} label="借用日期" />
    </div>
    <div class="row">
      <Segmented
        label="大樓"
        options={[
          { value: "all", label: "全部" },
          { value: "cs", label: "資工系館" },
          { value: "ee", label: "電綜大樓" },
        ]}
        bind:value={building}
      />
      <ToggleChip label="投影機" bind:pressed={projector} />
      <ToggleChip label="麥克風" bind:pressed={mic} />
    </div>
    <p class="note">
      date={date}・building={building}・projector={projector}・mic={mic}
    </p>
  </section>

  <section>
    <h2 class="lab-h">Tabs</h2>
    <Tabs
      label="借用紀錄"
      tabs={[
        { id: "pending", label: "審核中", count: 2 },
        { id: "active", label: "進行中", count: 1 },
        { id: "history", label: "歷史紀錄" },
      ]}
      bind:value={tab}
    />
    <p class="note">tab={tab}（←→ 鍵可切換）</p>
  </section>

  <section>
    <h2 class="lab-h">DoorPlate + DayBar</h2>
    <div class="stack">
      <DoorPlate
        code="INS201"
        building="資工系館"
        floor={2}
        name="電腦教室"
        capacity={60}
        equipment={["投影機", "麥克風", "電腦 60 台"]}
        lamp={lampForRoom({ active: true, available: true })}
      >
        {#snippet timeline()}
          <DayBar
            {ranges}
            selection={{ from: minutesOf("15:00"), to: minutesOf("17:00") }}
            label="今日 09:00–11:00、18:00–20:00 已占用，13:00–14:30 申請中"
          />
        {/snippet}
        {#snippet actions()}<Button variant="primary">借用此教室</Button
          >{/snippet}
      </DoorPlate>
      <DoorPlate
        code="EE105"
        building="電綜大樓"
        floor={1}
        name="階梯教室"
        capacity={120}
        equipment={["投影機"]}
        lamp={lampForRoom({ active: true, available: false })}
      />
      <DoorPlate
        code="INS310"
        building="資工系館"
        floor={3}
        name="討論室"
        capacity={8}
        lamp={lampForRoom({ active: false })}
        inactive
      />
    </div>
  </section>

  <section>
    <h2 class="lab-h">SlotPicker</h2>
    <div class="panel">
      <SlotPicker {spans} pastUntil={minutesOf("08:50")} bind:value={picked} />
    </div>
    <p class="note">value={JSON.stringify(picked)}</p>
  </section>

  <section>
    <h2 class="lab-h">Field</h2>
    <div class="fields">
      <Field label="借用事由" hint="例如：專題討論">
        <input bind:value={purpose} placeholder="請輸入借用事由" />
      </Field>
      <Field label="人數" figure>
        <input type="number" min="1" bind:value={people} />
      </Field>
      <Select
        label="大樓"
        options={[
          { value: "cs", label: "資工系館", hint: "INS・1–5F" },
          { value: "ee", label: "電綜大樓", hint: "EE・1–7F" },
          { value: "lib", label: "圖書館" },
        ]}
        bind:value={selectBuilding}
      />
      <Select
        label="樓層"
        placeholder="選擇樓層"
        options={[
          { value: "1", label: "1F" },
          { value: "2", label: "2F" },
          { value: "3", label: "3F" },
          { value: "4", label: "4F" },
          { value: "5", label: "5F" },
        ]}
        bind:value={selectFloor}
        hint="未選擇時顯示全部樓層"
      />
      <Select
        label="停用"
        options={[{ value: "x", label: "無法選擇" }]}
        value="x"
        disabled
      />
      <Field label="Email" error="請使用 @email.ntou.edu.tw 信箱">
        <input value="someone@gmail.com" />
      </Field>
      <Field label="唯讀">
        <input value="11057000" disabled />
      </Field>
    </div>
  </section>

  <section>
    <h2 class="lab-h">LoadingShape</h2>
    <div class="stack">
      <LoadingShape kind="lines" />
      <LoadingShape kind="plate" count={1} />
      <LoadingShape kind="record" count={1} />
      <LoadingShape kind="notice" count={1} />
      <LoadingShape kind="table" count={2} />
      <LoadingShape kind="detail" />
      <LoadingShape kind="account" />
    </div>
  </section>

  <section>
    <h2 class="lab-h">ConfirmModal + Toast</h2>
    <div class="row">
      <Button variant="board" onclick={() => (approveOpen = true)}
        >核准申請</Button
      >
      <Button
        variant="danger"
        onclick={() => {
          reason = "";
          rejectOpen = true;
        }}>拒絕申請</Button
      >
    </div>
  </section>
</div>

{#snippet requestSummary()}
  <dl class="summary">
    <dt>教室</dt>
    <dd>INS201 電腦教室</dd>
    <dt>時段</dt>
    <dd>
      2026-12-16（週三）<span class="figure">15:00</span>–<span class="figure"
        >17:00</span
      >
    </dd>
    <dt>申請人</dt>
    <dd>林同學・專題討論・<span class="figure">30</span> 人</dd>
  </dl>
{/snippet}

<ConfirmModal
  bind:open={approveOpen}
  eyebrow="REVIEW・審核"
  title="核准這筆申請？"
  summary={requestSummary}
  confirmLabel="核准"
  confirmVariant="board"
  {busy}
  onconfirm={() =>
    fakeSubmit("已核准 INS201 申請", "ok", () => (approveOpen = false))}
/>

<ConfirmModal
  bind:open={rejectOpen}
  eyebrow="REVIEW・審核"
  title="拒絕這筆申請？"
  summary={requestSummary}
  confirmLabel="拒絕"
  confirmVariant="danger"
  confirmDisabled={!reason.trim()}
  {busy}
  onconfirm={() =>
    fakeSubmit("已拒絕 INS201 申請", "busy", () => (rejectOpen = false))}
>
  <Field label="拒絕原因（必填）" hint="申請人會在通知中看到這段文字">
    <textarea rows="3" bind:value={reason}></textarea>
  </Field>
</ConfirmModal>

{#if toast}
  <Toast
    message={toast.message}
    tone={toast.tone}
    ondismiss={() => (toast = null)}
  />
{/if}

<style>
  .lab {
    display: flex;
    flex-direction: column;
    gap: 48px;
    padding: 32px 0 96px;
    background: var(--sand);
    color: var(--text);
    font-family: var(--font-body);
  }
  .lab-h {
    margin: 0 0 16px;
    padding-bottom: 6px;
    border-bottom: 2px solid var(--board);
    font-family: var(--font-figure);
    font-size: 20px;
    font-weight: 700;
    letter-spacing: 0.08em;
    text-transform: uppercase;
  }
  .frame {
    margin-bottom: 12px;
    border: 1px dashed var(--line-strong);
  }
  .row {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 12px;
    margin-bottom: 12px;
  }
  .stack {
    display: flex;
    flex-direction: column;
    gap: 16px;
  }
  .panel {
    padding: 20px;
    background: var(--paper);
    border: var(--border) solid var(--board);
  }
  .fields {
    display: grid;
    grid-template-columns: repeat(auto-fill, minmax(240px, 1fr));
    gap: 20px;
  }
  .note {
    margin: 8px 0 0;
    font-size: 13px;
    color: var(--text-muted);
  }
  .summary {
    display: grid;
    grid-template-columns: auto 1fr;
    gap: 6px 16px;
    margin: 0;
  }
  .summary dt {
    font-size: 13px;
    font-weight: 700;
    color: var(--text-muted);
  }
  .summary dd {
    margin: 0;
    font-weight: 700;
  }
  .summary .figure {
    font-size: 18px;
  }
</style>
