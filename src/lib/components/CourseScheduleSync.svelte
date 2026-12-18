<script lang="ts">
  import { api, json, message } from "#lib/api.ts";
  import { dateInput } from "#lib/time.ts";
  import Button from "#lib/ui/Button.svelte";
  import ConfirmModal from "#lib/ui/ConfirmModal.svelte";
  import Field from "#lib/ui/Field.svelte";

  type SyncResult = {
    term: string;
    slots: number;
    unmatched_rooms: number;
    skipped: number;
    conflicts: number;
  };

  const [year, month] = dateInput().split("-").map(Number);
  let academicYear = $state<number | undefined>(
    year - 1911 - (month < 7 ? 1 : 0),
  );
  let semester = $state(month === 7 || (month >= 8 && month < 11) ? "1" : "2");
  const term = $derived(
    academicYear ? String(academicYear).padStart(3, "0") + semester : "",
  );
  const spring115 = {
    first: "2027-02-22",
    last: "2027-06-11",
    excluded:
      "2027-02-28\n2027-03-01\n2027-04-02\n2027-04-04\n2027-04-05\n2027-04-06\n2027-04-07\n2027-04-30\n2027-05-01\n2027-06-09",
  };
  let first = $state("");
  let last = $state("");
  let excluded = $state("");
  let open = $state(false);
  let busy = $state(false);
  let error = $state("");
  let result = $state<SyncResult | null>(null);

  $effect(() => {
    const dates = term === "1152" ? spring115 : null;
    first = dates?.first ?? "";
    last = dates?.last ?? "";
    excluded = dates?.excluded ?? "";
    error = "";
  });

  async function sync() {
    if (busy || !term || !first || !last) return;
    const dates = excluded.split(/[\s,，]+/).filter(Boolean);
    if (
      first > last ||
      dates.some(
        (day) => !/^\d{4}-\d{2}-\d{2}$/.test(day) || day < first || day > last,
      )
    ) {
      error = "請確認上課起迄日期，停課日期須在區間內，格式為 YYYY-MM-DD。";
      return;
    }
    busy = true;
    error = "";
    try {
      result = await api<SyncResult>("/admin/rooms/course-schedule/sync", {
        method: "POST",
        body: json({
          term,
          first_day: first,
          last_day: last,
          excluded_dates: dates,
        }),
        signal: AbortSignal.timeout(90_000),
      });
      open = false;
    } catch (cause) {
      error = message(cause);
    } finally {
      busy = false;
    }
  }
</script>

<div class="course-sync">
  <Button
    variant="secondary"
    onclick={() => {
      error = "";
      open = true;
    }}>同步課表</Button
  >
  {#if result}
    <p role="status">
      {Number(result.term.slice(0, 3))} 學年　{result.term.at(-1)} 學期已同步
      {result.slots} 筆節次。
      {#if result.unmatched_rooms}有 {result.unmatched_rooms} 個教室代碼尚未對應到教室清單。{/if}
      {#if result.skipped}有 {result.skipped} 筆原始資料缺少可用的教室或節次。{/if}
      {#if result.conflicts}有 {result.conflicts} 筆現有借用與課表重疊，請到管理台查看。{/if}
    </p>
  {/if}
</div>

<ConfirmModal
  bind:open
  title="同步海大課表"
  confirmLabel="開始同步"
  confirmVariant="board"
  confirmDisabled={!term || term.length !== 4 || !first || !last}
  {busy}
  onconfirm={sync}
>
  <div class="course-fields">
    <Field label="學年度" figure>
      <input
        type="number"
        min="81"
        max="999"
        step="1"
        bind:value={academicYear}
        disabled={busy}
      />
    </Field>
    <Field label="學期">
      <select aria-label="學期" bind:value={semester} disabled={busy}>
        <option value="1">第 1 學期</option>
        <option value="2">第 2 學期</option>
      </select>
    </Field>
    <Field label="開始上課日期">
      <input type="date" bind:value={first} disabled={busy} />
    </Field>
    <Field label="最後上課日期">
      <input type="date" bind:value={last} disabled={busy} />
    </Field>
    <div class="full">
      <Field label="停課日期（選填）" hint="格式 YYYY-MM-DD，每行一個日期。">
        <textarea rows="2" bind:value={excluded} disabled={busy}></textarea>
      </Field>
    </div>
  </div>
  {#if busy}<p role="status">正在從海大查詢並同步課表…</p>{/if}
  {#if error}<p class="sync-error" role="alert">{error}</p>{/if}
</ConfirmModal>

<style>
  .course-sync {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 10px 16px;
    margin-bottom: 14px;
  }
  .course-sync p {
    margin: 0;
    color: var(--text-muted);
  }
  .course-fields {
    display: grid;
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: 12px;
  }
  .full {
    grid-column: 1 / -1;
  }
  .sync-error {
    color: var(--lamp-busy-text);
  }
</style>
