<script lang="ts">
  import { tick } from "svelte";
  import TimeField from "./TimeField.svelte";
  import { DAY_END, DAY_START, MIN_LENGTH, STEP } from "./slots";
  // Start and end as hour + minute, four typed-or-picked fields in 5-minute
  // steps. Filling one moves to the next. Picking an hour fills its minute, so
  // a time is never half chosen; moving the start keeps the current length.
  let {
    start = $bindable(null),
    end = $bindable(null),
    earliest = DAY_START,
    suggested = false,
    disabled = false,
    onchange,
  }: {
    /** Minutes after midnight, or null until chosen. */
    start?: number | null;
    end?: number | null;
    /** No start before this minute (today: what has already passed). */
    earliest?: number;
    /** Values filled in for the user: drawn lighter until picked. */
    suggested?: boolean;
    disabled?: boolean;
    onchange?: () => void;
  } = $props();

  let fields: (TimeField | undefined)[] = $state([]);
  // Wait for the next field to be enabled by the value just committed.
  const next = (index: number) => () =>
    void tick().then(() => fields[index + 1]?.focus());
  const hoursOf = (times: number[]) => [
    ...new Set(times.map((time) => Math.floor(time / 60))),
  ];
  const all = Array.from(
    { length: (DAY_END - DAY_START) / STEP + 1 },
    (_, index) => DAY_START + index * STEP,
  );

  const firstStart = $derived(Math.ceil(earliest / STEP) * STEP);
  const starts = $derived(
    all.filter((time) => time >= firstStart && time <= DAY_END - MIN_LENGTH),
  );
  const ends = $derived(
    all.filter(
      (time) => time >= (start ?? firstStart) + MIN_LENGTH && time <= DAY_END,
    ),
  );

  const startHours = $derived(hoursOf(starts));
  const startMinutes = $derived(
    start === null
      ? []
      : starts
          .filter((time) => Math.floor(time / 60) === Math.floor(start! / 60))
          .map((time) => time % 60),
  );
  const endHours = $derived(hoursOf(ends));
  const endMinutes = $derived(
    end === null
      ? []
      : ends
          .filter((time) => Math.floor(time / 60) === Math.floor(end! / 60))
          .map((time) => time % 60),
  );

  // Nearest allowed time in `list` within hour `hour`, keeping `minute` if it can.
  const inHour = (list: number[], hour: number, minute: number) => {
    const choices = list.filter((time) => Math.floor(time / 60) === hour);
    return choices.find((time) => time % 60 === minute) ?? choices[0] ?? null;
  };

  function setStart(next: number | null) {
    if (next === null) return;
    const length = start !== null && end !== null ? end - start : null;
    start = next;
    if (length !== null) end = Math.min(DAY_END, next + length);
    if (end !== null && end - next < MIN_LENGTH)
      end = Math.min(DAY_END, next + MIN_LENGTH);
    onchange?.();
  }
  function setEnd(next: number | null) {
    if (next === null) return;
    end = next;
    onchange?.();
  }
</script>

<div class="time-range">
  <div class="time" role="group" aria-label="開始時間">
    <TimeField
      bind:this={fields[0]}
      label="開始・時"
      placeholder="時"
      options={startHours}
      value={start === null ? null : Math.floor(start / 60)}
      {suggested}
      {disabled}
      onchange={(hour) =>
        setStart(inHour(starts, hour, start === null ? 0 : start % 60))}
      onfilled={next(0)}
    />
    <span class="colon" aria-hidden="true">:</span>
    <TimeField
      bind:this={fields[1]}
      onback={() => fields[0]?.eraseLast()}
      label="開始・分"
      placeholder="分"
      options={startMinutes}
      value={start === null ? null : start % 60}
      {suggested}
      disabled={disabled || start === null}
      onchange={(minute) => setStart(Math.floor(start! / 60) * 60 + minute)}
      onfilled={next(1)}
    />
  </div>
  <span class="dash" aria-hidden="true">–</span>
  <div class="time" role="group" aria-label="結束時間">
    <TimeField
      bind:this={fields[2]}
      onback={() => fields[1]?.eraseLast()}
      label="結束・時"
      placeholder="時"
      options={endHours}
      value={end === null ? null : Math.floor(end / 60)}
      {suggested}
      disabled={disabled || start === null}
      onchange={(hour) =>
        setEnd(inHour(ends, hour, end === null ? 0 : end % 60))}
      onfilled={next(2)}
    />
    <span class="colon" aria-hidden="true">:</span>
    <TimeField
      bind:this={fields[3]}
      onback={() => fields[2]?.eraseLast()}
      label="結束・分"
      placeholder="分"
      options={endMinutes}
      value={end === null ? null : end % 60}
      {suggested}
      disabled={disabled || end === null}
      onchange={(minute) => setEnd(Math.floor(end! / 60) * 60 + minute)}
    />
  </div>
</div>

<style>
  .time-range {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 10px;
  }
  .time {
    display: flex;
    align-items: center;
    gap: 4px;
  }
  .colon,
  .dash {
    font-weight: 700;
  }
</style>
