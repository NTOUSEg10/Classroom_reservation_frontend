<script lang="ts">
  import { floorLabel } from "#lib/floor.ts";
  import { onMount } from "svelte";
  import { page } from "$app/state";
  import { api, json, message, profile, initialize } from "#lib/api.ts";
  import {
    addDays,
    dateInput,
    taipeiISO,
    validateSlot,
    formatDateTime,
    todayClosed,
  } from "#lib/time.ts";
  import { showToast } from "#lib/ui/toast.ts";
  import type {
    Room,
    Collection,
    Eligibility,
    Reservation,
    RoomSchedule,
  } from "#lib/types.ts";
  import RoomMap from "#lib/components/RoomMap.svelte";
  import WeekSchedule from "#lib/components/WeekSchedule.svelte";
  import Button from "#lib/ui/Button.svelte";
  import ConfirmModal from "#lib/ui/ConfirmModal.svelte";
  import DatePicker from "#lib/ui/DatePicker.svelte";
  import EmptyState from "#lib/ui/EmptyState.svelte";
  import Field from "#lib/ui/Field.svelte";
  import { parseHeadcount } from "#lib/roomFilter.ts";
  import Light from "#lib/ui/Light.svelte";
  import PageTitle from "#lib/ui/PageTitle.svelte";
  import Segmented from "#lib/ui/Segmented.svelte";
  import LoadingShape from "#lib/ui/LoadingShape.svelte";
  import SlotPicker from "#lib/ui/SlotPicker.svelte";
  import Stepper from "#lib/ui/Stepper.svelte";
  import Hint from "#lib/ui/Hint.svelte";
  import { checks, hideTip, pointToButton, type Problem } from "#lib/ui/tip.ts";
  import { lampForStatus } from "#lib/ui/lamps.ts";
  import { autoRefresh, same } from "#lib/refresh.ts";
  import { minutesInDay, nowMinutes, shortDate } from "#lib/ui/dates.ts";
  import {
    DAY_END,
    DAY_START,
    STEP,
    checkWindow,
    clockOf,
    minutesOf,
    type Span,
    type Window,
  } from "#lib/ui/slots.ts";

  let room = $state<Room | null>(null);
  let eligibility = $state<Eligibility | null>(null);
  let loading = $state(true);
  let submitting = $state(false);
  let error = $state("");
  let date = $state(dateInput());
  let picked = $state<Window | null>(null);
  let mode = $state<"scheduled" | "immediate">("scheduled");
  // Clock for everything "now"-based on this page; ticks while it stays open.
  let now = $state(nowMinutes());
  // Immediate borrowing starts at the next 5-minute mark and moves with time.
  const immediateMinutes = $derived(Math.ceil(now / 5) * 5);
  // Immediate borrowing is offered 08:00–21:00 only; outside it the choice is
  // off, and a page left open past 21:00 goes back to scheduled.
  const immediateOpen = $derived(now >= 8 * 60 && now <= 21 * 60);
  $effect(() => {
    if (mode !== "immediate" || immediateOpen) return;
    mode = "scheduled";
    void pointToButton(
      ".head-actions [aria-disabled='true']",
      "已超過即時借用時段（08:00–21:00），已改為預約借用",
    );
  });
  let immediateLength = $state("60");
  let attendees = $state(1);
  let purpose = $state("");
  let created = $state<Reservation | null>(null);
  let confirmOpen = $state(false);
  // Bookings on the shown day, swapped in together with that day, so "past"
  // and the bookings never belong to different days on screen.
  let spans = $state<Span[]>([]);
  let spansDay = $state("");
  let scheduleError = $state("");
  let requestId = crypto.randomUUID();
  let lastPayload = "";
  let scheduleRequest = 0;

  const duration = (minutes: number) => {
    const hours = Math.floor(minutes / 60);
    const rest = minutes % 60;
    if (!hours) return `${rest} 分鐘`;
    return rest ? `${hours} 小時 ${rest} 分鐘` : `${hours} 小時`;
  };
  const clock = (minutes: number) =>
    `${String(Math.floor(minutes / 60)).padStart(2, "0")}:${String(minutes % 60).padStart(2, "0")}`;

  const immediateStart = $derived(
    mode === "immediate" ? clock(immediateMinutes) : "",
  );
  // The requested slot in "HH:MM", from the grid or from "now + length".
  const slot = $derived.by(() => {
    if (mode === "immediate") {
      if (!immediateStart) return null;
      const end = Math.min(
        minutesOf(immediateStart) + Number(immediateLength),
        22 * 60,
      );
      return { start: immediateStart, end: clock(end) };
    }
    return picked
      ? { start: clockOf(picked.start), end: clockOf(picked.end) }
      : null;
  });
  const slotMinutes = $derived(
    slot ? minutesOf(slot.end) - minutesOf(slot.start) : 0,
  );
  // Today, starts more than 5 minutes ago are over (as the server rules).
  const pastUntil = $derived(spansDay === dateInput() ? now - 5 : 0);
  // Back to search with the same day; the time only if one was carried here.
  const backLink = $derived.by(() => {
    const params = new URLSearchParams({
      date: page.url.searchParams.get("date") || date,
    });
    const start = page.url.searchParams.get("start");
    const end = page.url.searchParams.get("end");
    if (start && end) {
      params.set("start", start);
      params.set("end", end);
      if (page.url.searchParams.get("by") === "period")
        params.set("by", "period");
    }
    const people = page.url.searchParams.get("people");
    if (parseHeadcount(people)) params.set("people", people!);
    return `/?${params}`;
  });
  const lengths = [
    { value: "30", label: "30 分" },
    { value: "60", label: "1 小時" },
    { value: "120", label: "2 小時" },
    { value: "180", label: "3 小時" },
    { value: "240", label: "4 小時" },
  ];

  onMount(() => {
    date = page.url.searchParams.get("date") || date;
    // The head count the search was filtered by, as the starting 借用人數.
    attendees = parseHeadcount(page.url.searchParams.get("people")) ?? 1;
    // A day already over (old link, late visit) moves to the next open day.
    let moved = false;
    if (date < dateInput() || (date === dateInput() && todayClosed())) {
      date = todayClosed() ? addDays(dateInput(), 1) : dateInput();
      moved = true;
    }
    // Carry a searched window over when it is on the 10-minute grid and
    // inside opening hours; one already started moves to the next open slot
    // with the same length.
    const start = page.url.searchParams.get("start");
    const end = page.url.searchParams.get("end");
    if (
      start &&
      end &&
      /^\d{2}:\d{2}$/.test(start) &&
      /^\d{2}:\d{2}$/.test(end)
    ) {
      const from = minutesOf(start);
      const to = minutesOf(end);
      if (
        from % STEP === 0 &&
        to % STEP === 0 &&
        from >= DAY_START &&
        to <= DAY_END &&
        to > from
      ) {
        const length = to - from;
        let begin = from;
        if (date === dateInput() && from < now - 5) {
          begin = Math.max(DAY_START, Math.ceil(now / STEP) * STEP);
          moved = true;
        }
        picked = { start: begin, end: Math.min(begin + length, DAY_END) };
      }
    }
    if (moved)
      showToast(
        picked
          ? `原本的時段已過，已改為 ${shortDate(date)} ${clockOf(picked.start)}–${clockOf(picked.end)}`
          : `原本的日期已過，已改為 ${shortDate(date)}`,
      );
    const tick = setInterval(() => (now = nowMinutes()), 15_000);
    void load();
    // Someone else may book meanwhile: the slots follow, the pick stays and
    // the picker warns if it now overlaps.
    const stopRefresh = autoRefresh(() => {
      if (room && spansDay && !submitting) return loadDay(spansDay, true);
    });
    return () => {
      clearInterval(tick);
      stopRefresh();
    };
  });

  async function load() {
    loading = true;
    error = "";
    try {
      const result = await api<Collection<Room>>("/rooms");
      room = result.items.find((item) => item.id === page.params.id) || null;
      if (!room) throw new Error("找不到此教室，請回到教室列表重新選擇。");
      await initialize();
      if ($profile) eligibility = await api<Eligibility>("/me/eligibility");
      void loadDay(date);
    } catch (cause) {
      error = message(cause);
    } finally {
      loading = false;
    }
  }

  // quiet: a background round. It never cancels a load the user started,
  // and a failure leaves the shown day as it is.
  async function loadDay(day: string, quiet = false) {
    if (!room) return;
    const current = quiet ? scheduleRequest : ++scheduleRequest;
    if (!quiet) scheduleError = "";
    try {
      const result = await api<RoomSchedule>(
        `/rooms/${room.id}/schedule?${new URLSearchParams({ start: taipeiISO(day, "08:00"), end: taipeiISO(day, "22:00"), pending: "true" })}`,
      );
      if (current !== scheduleRequest) return;
      const next: Span[] = result.items.map((item) => ({
        from: minutesInDay(item.starts_at, day),
        to: minutesInDay(item.ends_at, day),
        kind: item.status === "pending" ? "pending" : "busy",
      }));
      for (const item of result.courses ?? []) {
        next.push({
          from: minutesInDay(item.starts_at, day),
          to: minutesInDay(item.ends_at, day),
          kind: "course",
        });
      }
      for (const item of result.closures ?? []) {
        next.push({
          from: minutesInDay(item.starts_at, day),
          to: minutesInDay(item.ends_at, day),
          kind: "closure",
        });
      }
      if (!same(next, spans)) spans = next;
      spansDay = day;
      scheduleError = "";
    } catch (cause) {
      if (current !== scheduleRequest || quiet) return;
      spans = [];
      spansDay = day;
      scheduleError = `無法載入當日占用：${message(cause)}`;
    }
  }

  function changeDate(next: string) {
    picked = null;
    void loadDay(next);
  }

  function setMode(value: "immediate" | "scheduled") {
    mode = value;
    hideTip();
    if (value === "immediate") {
      now = nowMinutes();
      date = dateInput();
      void loadDay(date);
    }
  }

  // The time is picked above the form: its problems join the form's own
  // checks (people, purpose), and the first one in page order is pointed to.
  function slotProblems(): Problem[] {
    const picker = document.querySelector<HTMLElement>(".slot-picker");
    const part = (label: string) =>
      picker?.querySelector<HTMLInputElement>(`input[aria-label="${label}"]`);
    if (mode === "scheduled" && !slot) {
      const start = part("開始・時");
      const startMissing = !start?.value;
      const field = startMissing ? start : part("結束・時");
      if (!field) return [];
      return [
        { field, text: startMissing ? "請選擇開始時間" : "請選擇結束時間" },
      ];
    }
    const where =
      mode === "scheduled"
        ? picker?.querySelector<HTMLElement>(".track")
        : document.querySelector<HTMLElement>(".now");
    if (!where || !slot) return [];
    const text = validateSlot(date, slot.start, slot.end, new Date(), true);
    if (text) return [{ field: where, text }];
    if (spansDay === date) {
      const window = checkWindow(
        { start: minutesOf(slot.start), end: minutesOf(slot.end) },
        spans,
      );
      if (window.closureOverlap)
        return [{ field: where, text: "此時段暫停借用，請改選時段。" }];
      if (window.courseOverlap)
        return [{ field: where, text: "此時段有課程，請調整借用時間。" }];
    }
    return [];
  }
  function review() {
    if (!room) return;
    confirmOpen = true;
  }

  async function submit() {
    if (!room || !slot || submitting) return;
    const payload = {
      room_id: room.id,
      starts_at: taipeiISO(date, slot.start),
      ends_at: taipeiISO(date, slot.end),
      purpose: purpose.trim(),
      attendees,
      mode,
    };
    const fingerprint = json(payload);
    if (lastPayload && lastPayload !== fingerprint)
      requestId = crypto.randomUUID();
    lastPayload = fingerprint;
    submitting = true;
    try {
      created = await api<Reservation>("/reservations", {
        method: "POST",
        body: json({
          ...payload,
          request_id: requestId,
        }),
      });
      requestId = crypto.randomUUID();
      confirmOpen = false;
    } catch (cause) {
      confirmOpen = false;
      // Not any field's fault: floated on the button that sent it.
      void pointToButton(".apply form button[type='submit']", message(cause));
    } finally {
      submitting = false;
    }
  }
</script>

<svelte:head
  ><title>{room?.name || "教室詳情"} | 海大教室借用平台</title></svelte:head
>

<PageTitle eyebrow="ROOM DETAIL・教室詳情" title={room?.name || "教室詳情"}>
  {#snippet actions()}<Button variant="secondary" href={backLink}
      >← 回查詢結果</Button
    >{/snippet}
</PageTitle>

<div class="page">
  {#if loading}
    <LoadingShape kind="detail" label="正在載入教室資訊" />
  {:else if error}
    <EmptyState icon="location" tone="error" title="無法載入教室" body={error}>
      {#snippet actions()}<Button variant="primary" onclick={load}
          >重新載入</Button
        ><Button variant="secondary" href="/">回到教室查詢</Button>{/snippet}
    </EmptyState>
  {:else if created}
    {@const lamp = lampForStatus(created.status)}
    <section class="done" role="status">
      <span class="eyebrow">SUBMITTED・已送出</span>
      <h2>借用申請已送出</h2>
      <p class="done-line">
        {room?.code}
        {room?.name}・{formatDateTime(created.starts_at)}
      </p>
      <p class="done-line">
        目前狀態：<Light
          tone={lamp.tone}
          label={lamp.label}
          detail={lamp.detail}
          pulse={lamp.pulse}
        />
      </p>
      <p class="hint">
        管理員審核後會通知你。審核中或已核准的申請，可在借用開始前到『我的借用』取消。
      </p>
      <div class="row">
        <Button variant="primary" href="/reservations">查看我的借用 →</Button>
        <Button variant="secondary" href={backLink}>繼續查詢教室</Button>
      </div>
    </section>
  {:else if room}
    <div class="grid">
      <aside class="info">
        <div class="plate">
          <span class="eyebrow on-board">ROOM</span>
          <strong class="figure code">{room.code}</strong>
          <span class="where">{room.building}・{floorLabel(room.floor)}</span>
        </div>
        <dl>
          <dt class="eyebrow">SEATS・容納</dt>
          <dd>
            {#if room.capacity == null}
              <span class="cap-unknown">未提供</span>
            {:else}
              <span class="figure-unit"
                ><b class="figure big">{room.capacity}</b><span>人</span></span
              >
            {/if}
          </dd>
          <dt class="eyebrow">EQUIPMENT・設備</dt>
          <dd class="equip">
            {#each room.equipment as item (item)}<span>{item}</span>{:else}<span
                class="none">未登錄設備</span
              >{/each}
          </dd>
          <dt class="eyebrow">LOCATION・位置</dt>
          <dd><RoomMap {room} /></dd>
        </dl>
      </aside>

      <section class="booking" aria-label="借用申請">
        <div class="block">
          <div class="block-head">
            <h2>選擇時段</h2>
            <div class="head-actions">
              <Button variant="secondary" href="#week">查看本週占用 ↓</Button>
              <Segmented
                label="借用方式"
                options={[
                  { value: "scheduled", label: "預約借用" },
                  {
                    value: "immediate",
                    label: "即時借用",
                    disabled: !immediateOpen,
                    reason: "即時借用開放 08:00–21:00，其他時間請改用預約借用",
                  },
                ]}
                value={mode}
                onchange={setMode}
              />
            </div>
          </div>
          {#if mode === "scheduled"}
            <DatePicker
              bind:value={date}
              label="借用日期"
              max={addDays(dateInput(), 90)}
              onchange={changeDate}
            />
            {#if scheduleError}<p class="warn" role="alert">
                {scheduleError}
              </p>{/if}
            <SlotPicker
              {spans}
              {pastUntil}
              byPeriod={page.url.searchParams.get("by") === "period"}
              bind:value={picked}
              onchange={() => {
                hideTip();
              }}
            />
          {:else}
            <p class="now">
              今天 {shortDate(date)}・從 <b class="figure">{immediateStart}</b> 開始
            </p>
            <Segmented
              label="借用長度"
              options={lengths}
              bind:value={immediateLength}
            />
          {/if}
          <Hint>
            每筆 30 分鐘至 8 小時，開放 08:00–22:00，最多預約 90
            天內。時區：臺北（UTC+8）。
          </Hint>
          {#if mode === "immediate"}<Hint>
              即時借用須由管理員在開始後 15 分鐘內核准，逾時會自動取消。
            </Hint>{/if}
        </div>

        <div class="block apply">
          <span class="eyebrow">APPLY・借用申請</span>
          <p class="summary">
            {#if slot}
              {shortDate(date)}・<b class="figure">{slot.start}</b>–<b
                class="figure">{slot.end}</b
              >・{duration(slotMinutes)}
            {:else}
              尚未選擇時段
            {/if}
          </p>
          {#if !$profile}
            <EmptyState
              icon="user"
              title="登入後才能申請"
              body="請用學校 Google 帳號登入，並完成校園身分驗證。"
            >
              {#snippet actions()}<Button variant="primary" href="/login"
                  >登入 / 註冊</Button
                >{/snippet}
            </EmptyState>
          {:else if !eligibility?.eligible}
            <EmptyState
              icon="shield"
              title="目前無法申請"
              body={eligibility?.reason ||
                "請先完成校園身分驗證，確認借用資格。"}
            >
              {#snippet actions()}<Button variant="primary" href="/account"
                  >查看帳號與借用資格</Button
                >{/snippet}
            </EmptyState>
          {:else}
            <form
              class="form"
              use:checks={{ extra: slotProblems }}
              onsubmit={(event) => {
                event.preventDefault();
                review();
              }}
            >
              <Field
                label="借用人數"
                hint={room.capacity == null
                  ? "包含提出申請的借用人。這間教室容量未提供，請自行確認座位是否足夠。"
                  : `包含提出申請的借用人，最多 ${room.capacity} 人。`}
                figure
              >
                <Stepper
                  bind:value={attendees}
                  name="借用人數"
                  unit="人"
                  min={1}
                  max={room.capacity ?? 1000}
                  required
                />
              </Field>
              <Field
                label="借用事由"
                count={{ length: purpose.length, max: 500 }}
              >
                <textarea
                  bind:value={purpose}
                  rows="3"
                  placeholder="例如：專題小組討論、系學會會議"
                  maxlength="500"
                  required></textarea>
              </Field>
              <Button variant="primary" size="lg" type="submit">送出申請</Button
              >
              <Hint>送出後為「審核中」，結果會出現在我的借用與通知。</Hint>
            </form>
          {/if}
        </div>
      </section>
    </div>

    <section class="week-block" id="week" aria-label="本週占用">
      <div class="block-head">
        <span class="eyebrow">WEEK・本週占用</span>
      </div>
      <WeekSchedule {room} {date} />
    </section>
  {/if}
</div>

{#snippet confirmSummary()}
  {#if room && slot}
    <p class="confirm-line">
      <b>{room.code} {room.name}</b>
    </p>
    <p class="confirm-line">
      {shortDate(date)}・<b class="figure">{slot.start}</b>–<b class="figure"
        >{slot.end}</b
      >・{duration(slotMinutes)}
    </p>
    <p class="confirm-line">
      <b class="figure">{attendees}</b> 人・{purpose.trim()}
    </p>
  {/if}
{/snippet}

<ConfirmModal
  bind:open={confirmOpen}
  eyebrow="CONFIRM・確認申請"
  title="確認送出借用申請？"
  summary={confirmSummary}
  confirmLabel="確認送出"
  cancelLabel="返回修改"
  busy={submitting}
  onconfirm={submit}
>
  <p class="modal-note">
    送出後需管理員審核。審核中或已核准的申請，可在借用開始前到『我的借用』取消。
  </p>
</ConfirmModal>

<style>
  .cap-unknown {
    font-size: 16px;
    font-weight: 700;
    color: var(--text-muted);
  }
  .page {
    margin-top: 24px;
  }
  .grid {
    display: grid;
    grid-template-columns: 340px minmax(0, 1fr);
    gap: 32px;
    align-items: start;
  }
  .info {
    display: flex;
    flex-direction: column;
    gap: 20px;
  }
  .plate {
    display: flex;
    flex-direction: column;
    gap: 6px;
    padding: 20px 22px;
    background: var(--board);
    color: var(--paper);
    border-bottom: 6px solid var(--gold);
  }
  .on-board {
    color: var(--gold);
  }
  .code {
    font-size: 56px;
    white-space: nowrap;
  }
  .where {
    color: var(--board-muted);
    font-size: 14px;
  }
  dl {
    display: flex;
    flex-direction: column;
    gap: 6px;
    margin: 0;
  }
  dd {
    margin: 0 0 14px;
  }
  .big {
    font-size: 40px;
  }
  .equip {
    display: flex;
    flex-wrap: wrap;
    gap: 6px;
  }
  .equip span {
    padding: 2px 10px;
    border: 1px solid var(--line-strong);
    background: var(--paper);
    font-size: 14px;
  }
  .equip .none {
    border-style: dashed;
    color: var(--text-muted);
  }
  .booking {
    display: flex;
    flex-direction: column;
    gap: 20px;
  }
  .block {
    display: flex;
    flex-direction: column;
    gap: 16px;
    padding: 22px 24px;
    background: var(--paper);
    border: var(--border) solid var(--board);
  }
  .block-head {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    justify-content: space-between;
    gap: 12px;
  }
  h2 {
    margin: 0;
    font-size: 22px;
    font-weight: 900;
    line-height: 1.3;
    letter-spacing: 0;
  }
  .apply {
    border-left-width: 8px;
  }
  .summary {
    height: 36px;
    line-height: 36px;
    margin: 0;
    font-size: 18px;
    font-weight: 700;
  }
  .summary .figure {
    font-size: 26px;
    line-height: 1;
  }
  .form {
    display: flex;
    flex-direction: column;
    gap: 18px;
    align-items: stretch;
  }
  .form :global(.btn) {
    align-self: flex-start;
  }
  .now {
    margin: 0;
    font-weight: 700;
  }
  .now .figure {
    font-size: 26px;
  }
  .hint {
    margin: 0;
    font-size: 13px;
    color: var(--text-muted);
  }
  .warn {
    margin: 0;
    padding: 8px 12px;
    background: var(--lamp-wait-halo);
    color: var(--lamp-wait-text);
    border-left: 4px solid var(--lamp-wait);
    font-size: 14px;
    font-weight: 700;
  }
  .head-actions {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 12px;
  }
  .week-block {
    scroll-margin-top: calc(var(--header-height) + 16px);
    margin-top: 40px;
  }
  .week-block .block-head {
    margin-bottom: 12px;
    padding-bottom: 8px;
    border-bottom: var(--border) solid var(--board);
  }
  .done {
    display: flex;
    flex-direction: column;
    gap: 10px;
    max-width: 720px;
    padding: 28px 32px;
    background: var(--paper);
    border: var(--border) solid var(--board);
    border-left: 8px solid var(--lamp-ok);
  }
  .done h2 {
    font-size: 28px;
  }
  .done-line {
    margin: 0;
    font-weight: 700;
  }
  .row {
    display: flex;
    flex-wrap: wrap;
    gap: 12px;
    margin-top: 8px;
  }
  .confirm-line {
    margin: 0;
  }
  .confirm-line .figure {
    font-size: 20px;
  }
  .modal-note {
    margin: 0;
    font-size: 14px;
    color: var(--text-soft);
  }
  @media (max-width: 720px) {
    .grid {
      grid-template-columns: minmax(0, 1fr);
      gap: 24px;
    }
    .block {
      padding: 18px 16px;
    }
    .code {
      font-size: 44px;
    }
  }
</style>
