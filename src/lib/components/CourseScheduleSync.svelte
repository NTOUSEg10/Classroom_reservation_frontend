<script lang="ts">
  import { api, json, message } from "#lib/api.ts";
  import {
    courseSyncReport,
    type CourseSyncResult,
  } from "#lib/courseSyncReport.ts";
  import { addDays } from "#lib/time.ts";
  import Button from "#lib/ui/Button.svelte";
  import ConfirmModal from "#lib/ui/ConfirmModal.svelte";
  import DatePicker from "#lib/ui/DatePicker.svelte";
  import { showToast } from "#lib/ui/toast.ts";
  import CourseExclusions, {
    excludedDateLines,
  } from "./CourseExclusions.svelte";

  type TermDates = { first: string; last: string; excluded: string };

  // Published NTOU calendars, from the first class through the last exam day.
  // https://academic.ntou.edu.tw/p/412-1005-834.php?Lang=zh-tw
  const calendarDefaults: Partial<Record<string, TermDates>> = {
    "1141": {
      first: "2025-09-08",
      last: "2025-12-26",
      excluded:
        "2025-09-28\n2025-09-29\n2025-10-06\n2025-10-10\n2025-10-24\n2025-10-25\n2025-12-25",
    },
    "1142": {
      first: "2026-02-23",
      last: "2026-06-12",
      excluded:
        "2026-02-27\n2026-02-28\n2026-04-02\n2026-04-03\n2026-04-04\n2026-04-05\n2026-04-06\n2026-04-07\n2026-05-01",
    },
    "1151": {
      first: "2026-09-07",
      last: "2026-12-25",
      excluded:
        "2026-09-25\n2026-09-28\n2026-10-09\n2026-10-10\n2026-10-25\n2026-10-26\n2026-12-25",
    },
    "1152": {
      first: "2027-02-22",
      last: "2027-06-11",
      excluded:
        "2027-02-28\n2027-03-01\n2027-04-02\n2027-04-04\n2027-04-05\n2027-04-06\n2027-04-07\n2027-04-30\n2027-05-01\n2027-06-09",
    },
  };
  let term = $state("");
  let loadingTerm = $state(false);
  let termError = $state("");
  const academicYear = $derived(Number(term.slice(0, 3)));
  const semester = $derived(term.at(-1));
  let first = $state("");
  let last = $state("");
  let excluded = $state("");
  let open = $state(false);
  let busy = $state(false);
  let error = $state("");
  // What the last sync did, for the page to show under its toolbar.
  let { report = $bindable("") }: { report?: string } = $props();
  const teachingYear = $derived(
    academicYear + 1911 + (semester === "2" ? 1 : 0),
  );
  const yearStart = $derived(`${teachingYear}-01-01`);
  const yearEnd = $derived(`${teachingYear}-12-31`);
  const excludedLines = $derived(excludedDateLines(excluded, first, last));
  const invalidExclusions = $derived(
    excludedLines.some((line) => line.problem),
  );

  function applyTerm(published: string) {
    if (published === term) return;
    term = published;
    const dates = calendarDefaults[term];
    if (dates) {
      ({ first, last, excluded } = dates);
      return;
    }
    const anchor =
      String(teachingYear) + (semester === "2" ? "-02-15" : "-09-01");
    const weekday = new Date(anchor + "T00:00:00Z").getUTCDay();
    first = addDays(anchor, (8 - weekday) % 7);
    last = addDays(first, 15 * 7 + 4);
    excluded = "";
  }

  async function loadTerm() {
    if (loadingTerm) return;
    loadingTerm = true;
    termError = "";
    error = "";
    try {
      const published = await api<{ term: string }>(
        "/admin/rooms/course-schedule/term",
        { signal: AbortSignal.timeout(30_000) },
      );
      applyTerm(published.term);
    } catch (cause) {
      termError = message(cause);
    } finally {
      loadingTerm = false;
    }
  }

  async function sync() {
    if (
      busy ||
      loadingTerm ||
      termError ||
      !term ||
      !first ||
      !last ||
      invalidExclusions
    )
      return;
    if (first > last) {
      error = "請確認上課起迄日期。";
      return;
    }
    busy = true;
    error = "";
    try {
      const result = await api<CourseSyncResult>(
        "/admin/rooms/course-schedule/sync",
        {
          method: "POST",
          body: json({
            term,
            first_day: first,
            last_day: last,
            excluded_dates: excludedLines.flatMap((line) => line.dates),
          }),
          signal: AbortSignal.timeout(100_000),
        },
      );
      report = courseSyncReport(result);
      open = false;
      showToast("課表同步完成，結果顯示在教室列表上方。");
    } catch (cause) {
      error = message(cause);
    } finally {
      busy = false;
    }
  }
</script>

<div class="course-sync">
  <Button
    variant="board"
    onclick={() => {
      open = true;
      void loadTerm();
    }}>同步課表</Button
  >
</div>

<ConfirmModal
  bind:open
  title="同步海大課表"
  confirmLabel="開始同步"
  confirmVariant="board"
  confirmDisabled={loadingTerm ||
    !!termError ||
    !term ||
    !first ||
    !last ||
    invalidExclusions}
  {busy}
  footerStatus={busy ? "正在從海大查詢並同步課表…" : undefined}
  onconfirm={sync}
>
  <div class="course-fields">
    {#if loadingTerm}
      <p class="full date-note" role="status">正在查詢海大目前公開的學期…</p>
    {:else if termError}
      <div class="full term-field">
        <p class="sync-error" role="alert">{termError}</p>
        <Button size="sm" onclick={loadTerm}>重新查詢學期</Button>
      </div>
    {:else if open && term}
      <div class="full term-field">
        <span class="field-label">海大目前公開學期</span>
        <strong>{academicYear} 學年度第 {semester} 學期</strong>
      </div>
      {#key term}
        <div class="course-dates">
          <DatePicker
            calendarOnly
            label="開始上課日期"
            bind:value={first}
            min={yearStart}
            max={last >= yearStart && last < yearEnd ? last : yearEnd}
            initialDate={`${teachingYear}-${semester === "2" ? "02" : "09"}-01`}
            disabled={busy}
          />
          <DatePicker
            calendarOnly
            label="結束上課日期"
            bind:value={last}
            min={first || yearStart}
            max={addDays(first || yearEnd, 184)}
            initialDate={`${teachingYear}-${semester === "2" ? "06" : "12"}-01`}
            disabled={busy}
          />
        </div>
        {#if !calendarDefaults[term]}
          <p class="full date-note">
            已帶入參考起訖日期，請依該學期校曆調整上課及停課日期。
          </p>
        {/if}
        <div class="full">
          <CourseExclusions
            bind:value={excluded}
            lines={excludedLines}
            disabled={busy}
          />
        </div>
      {/key}
    {/if}
  </div>
  {#if error}<p class="sync-error" role="alert">{error}</p>{/if}
</ConfirmModal>

<style>
  .course-sync {
    display: flex;
  }
  .course-fields {
    display: grid;
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: 12px;
  }
  .course-dates,
  .full {
    grid-column: 1 / -1;
  }
  .course-dates {
    display: grid;
    grid-template-columns: repeat(2, minmax(0, 1fr));
    align-items: start;
    gap: 12px;
  }
  .term-field {
    display: grid;
    justify-items: start;
    gap: 6px;
  }
  .date-note {
    margin: 0;
    color: var(--text-muted);
    font-size: 13px;
  }
  .sync-error {
    color: var(--lamp-busy-text);
  }
</style>
