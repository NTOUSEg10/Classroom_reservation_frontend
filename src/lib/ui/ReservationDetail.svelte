<script lang="ts">
  import type { Reservation } from "#lib/types.ts";
  import { dateInput, formatDateTime, formatTime } from "#lib/time.ts";
  import ConflictList from "./ConflictList.svelte";
  import Light from "./Light.svelte";
  import { shortDate } from "./dates";
  import { lampForReservation, modeLabel, replies } from "./reservationInfo";
  // Everything about one reservation, for a detail sheet: the full purpose
  // (cards and tables cut it to one line) and every admin reply.
  let {
    record,
    admin = false,
    keys = false,
  }: {
    record: Reservation;
    /** Show who applied and the record id. */
    admin?: boolean;
    /** The key desk's view: the time large, the keys, the purpose folded. */
    keys?: boolean;
  } = $props();

  const lamp = $derived(lampForReservation(record));
  const history = $derived(replies(record));
</script>

{#if keys}
  <div class="detail">
    <div class="status">
      <Light
        tone={lamp.tone}
        label={lamp.label}
        detail={lamp.detail}
        pulse={lamp.pulse}
      />
    </div>
    <p class="when">
      <span>{shortDate(dateInput(new Date(record.starts_at)))}</span>
      <b class="figure"
        >{formatTime(record.starts_at)}–{formatTime(record.ends_at)}</b
      >
    </p>
    <dl class="facts">
      <div>
        <dt>借用人</dt>
        <dd>{record.user_name || record.user_id}</dd>
      </div>
      <div>
        <dt>人數</dt>
        <dd><b class="figure">{record.attendees}</b> 人</dd>
      </div>
      <div>
        <dt>交付鑰匙</dt>
        <dd>
          {record.key_handed_at
            ? formatDateTime(record.key_handed_at)
            : "尚未交付"}
        </dd>
      </div>
      <div>
        <dt>歸還鑰匙</dt>
        <dd>
          {record.key_returned_at
            ? formatDateTime(record.key_returned_at)
            : "尚未歸還"}
        </dd>
      </div>
    </dl>
    <details>
      <summary>借用事由</summary>
      <p class="purpose">{record.purpose}</p>
    </details>
  </div>
{:else}
  <div class="detail">
    <div class="status">
      <Light
        tone={lamp.tone}
        label={lamp.label}
        detail={lamp.detail}
        pulse={lamp.pulse}
      />
      <span class="applied">登記於 {formatDateTime(record.created_at)}</span>
    </div>

    <dl class="facts">
      <div class="wide">
        <dt>時段</dt>
        <dd>
          {shortDate(dateInput(new Date(record.starts_at)))}・<b class="figure"
            >{formatTime(record.starts_at)}–{formatTime(record.ends_at)}</b
          >
        </dd>
      </div>
      <div>
        <dt>模式</dt>
        <dd>{modeLabel(record.mode)}</dd>
      </div>
      <div>
        <dt>人數</dt>
        <dd><b class="figure">{record.attendees}</b> 人</dd>
      </div>
      {#if admin}
        <div>
          <dt>申請人</dt>
          <dd>{record.user_name || record.user_id}</dd>
        </div>
        <div>
          <dt>紀錄編號</dt>
          <dd class="mono">{record.id}</dd>
        </div>
      {/if}
    </dl>

    {#if admin && record.conflicts?.length}
      <section>
        <h3>時段衝突（{record.conflicts.length} 筆，依登記時間）</h3>
        <ConflictList conflicts={record.conflicts} open />
      </section>
    {/if}

    <section>
      <h3>借用事由</h3>
      <p class="purpose">{record.purpose}</p>
    </section>

    <section>
      <h3>管理員回覆</h3>
      {#if history.length}
        <ol class="replies">
          {#each history as reply (reply.label)}
            <li>
              <span class="label">{reply.label}</span>
              {#if reply.text}<span class="text">{reply.text}</span>{:else}<span
                  class="text figure">{formatDateTime(reply.at!)}</span
                >{/if}
            </li>
          {/each}
        </ol>
      {:else}
        <p class="none">尚無回覆。</p>
      {/if}
    </section>
  </div>
{/if}

<style>
  .detail {
    display: flex;
    flex-direction: column;
    gap: 18px;
  }
  .status {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 12px;
  }
  .applied {
    font-size: 13px;
    color: var(--text-muted);
  }
  .facts {
    display: grid;
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: 12px 20px;
    margin: 0;
    padding: 14px 16px;
    background: var(--sand);
    border-left: 4px solid var(--board);
  }
  .when {
    display: flex;
    align-items: baseline;
    gap: 12px;
    margin: 0;
    color: var(--text-soft);
  }
  .when b {
    font-size: 32px;
    color: var(--text);
  }
  details summary {
    font-size: 14px;
    font-weight: 700;
    color: var(--gold-text);
    cursor: pointer;
  }
  details .purpose {
    margin-top: 8px;
  }
  .facts .wide {
    grid-column: 1 / -1;
  }
  dt {
    font-size: 13px;
    font-weight: 700;
    color: var(--text-muted);
  }
  dd {
    margin: 0;
    min-width: 0;
    overflow-wrap: anywhere;
  }
  dd .figure {
    font-size: 20px;
  }
  .mono {
    font-family: ui-monospace, "SF Mono", Menlo, monospace;
    font-size: 13px;
  }
  section {
    display: flex;
    flex-direction: column;
    gap: 8px;
  }
  h3 {
    margin: 0;
    font-size: 14px;
    font-weight: 700;
    color: var(--gold-text);
  }
  /* Six lines at most; a longer purpose scrolls in its own box. */
  .purpose {
    box-sizing: content-box;
    max-height: calc(1.7em * 6);
    overflow-y: auto;
    margin: 0;
    padding: 8px 10px;
    background: var(--sand);
    white-space: pre-wrap;
    overflow-wrap: anywhere;
    line-height: 1.7;
  }
  .replies {
    display: flex;
    flex-direction: column;
    gap: 8px;
    margin: 0;
    padding: 0;
    list-style: none;
  }
  .replies li {
    display: grid;
    grid-template-columns: 72px minmax(0, 1fr);
    gap: 12px;
    padding-bottom: 8px;
    border-bottom: 1px solid var(--line);
  }
  .replies li:last-child {
    border-bottom: 0;
    padding-bottom: 0;
  }
  .label {
    font-size: 13px;
    font-weight: 700;
    color: var(--text-soft);
    padding-top: 2px;
  }
  .text {
    white-space: pre-wrap;
    overflow-wrap: anywhere;
  }
  .none {
    margin: 0;
    color: var(--text-muted);
  }
</style>
