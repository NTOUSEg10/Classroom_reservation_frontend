<script lang="ts">
  import { onMount } from "svelte";
  import {
    initialize,
    identity,
    session,
    profile,
    api,
    json,
    message,
    refreshIdentity,
  } from "$lib/api";
  import type { Eligibility } from "$lib/types";
  import Button from "$lib/ui/Button.svelte";
  import EmptyState from "$lib/ui/EmptyState.svelte";
  import Field from "$lib/ui/Field.svelte";
  import Light from "$lib/ui/Light.svelte";
  import PageTitle from "$lib/ui/PageTitle.svelte";
  import LoadingShape from "$lib/ui/LoadingShape.svelte";
  import Toast from "$lib/ui/Toast.svelte";
  import PushSwitch from "$lib/ui/PushSwitch.svelte";

  let loading = $state(true);
  let busy = $state(false);
  let error = $state("");
  let success = $state("");
  let eligibility = $state<Eligibility | null>(null);
  let name = $state("");
  let phone = $state("");
  let department = $state("");
  let institutionalId = $state("");
  let toastTimer: ReturnType<typeof setTimeout> | undefined;

  const points = $derived(eligibility?.violation_points ?? 0);

  onMount(() => {
    void load();
    return () => clearTimeout(toastTimer);
  });
  function toast(text: string) {
    success = text;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => (success = ""), 5000);
  }
  async function load(): Promise<boolean> {
    loading = true;
    error = "";
    try {
      await initialize();
      if ($session) {
        await refreshIdentity();
        if ($profile) {
          institutionalId = $profile.institutional_id;
          const owner = $session?.user.id;
          const result = await api<Eligibility>("/me/eligibility");
          if ($session?.user.id === owner) eligibility = result;
        }
      }
      return true;
    } catch (cause) {
      error = message(cause);
      return false;
    } finally {
      loading = false;
    }
  }
  async function register() {
    busy = true;
    error = "";
    success = "";
    try {
      await api("/auth/register", {
        method: "POST",
        body: json({
          name: name.trim(),
          phone: phone.trim(),
          department: department.trim(),
          institutional_id: institutionalId.trim(),
        }),
      });
      if (await load()) toast("基本資料已完成，你現在可以提出借用申請。");
    } catch (cause) {
      error = message(cause);
    } finally {
      busy = false;
    }
  }
  async function verify() {
    busy = true;
    error = "";
    success = "";
    try {
      await api("/me/verify", {
        method: "POST",
        body: json({ institutional_id: institutionalId.trim() }),
      });
      if (await load()) toast("校園身分驗證完成，你現在可以提出借用申請。");
    } catch (cause) {
      error = message(cause);
    } finally {
      busy = false;
    }
  }
</script>

<svelte:head><title>帳號與基本資料 | 海大教室借用平台</title></svelte:head>

<PageTitle eyebrow="ACCOUNT・帳號" title="帳號與基本資料" />

<div class="page">
  {#if error}
    <p class="flash" role="alert">
      {error}<button type="button" onclick={load}>重新載入</button>
    </p>
  {/if}

  {#if loading}
    <LoadingShape kind="account" label="正在確認帳號資訊" />
  {:else if $identity?.onboarding_required}
    <div class="grid">
      <section class="card" aria-labelledby="onboarding-title">
        <span class="eyebrow">FIRST SIGN-IN・完成基本資料</span>
        <h2 id="onboarding-title">完成基本資料</h2>
        <p class="lead">
          聯絡資訊供管理員處理借用與鑰匙交還。送出後即可查詢借用資格。
        </p>
        <form
          class="form"
          onsubmit={(event) => {
            event.preventDefault();
            void register();
          }}
        >
          <Field
            label="學校 Google 信箱"
            hint="信箱來自 Google 登入，無法在此修改。"
          >
            <input
              type="email"
              value={$identity.email}
              readonly
              disabled
              autocomplete="email"
            />
          </Field>
          <div class="pair">
            <Field label="姓名">
              <input
                autocomplete="name"
                bind:value={name}
                minlength="1"
                maxlength="80"
                required
              />
            </Field>
            <Field label="校園證號" hint="學生或教職員證號，6–16 位英數字。">
              <input
                autocomplete="off"
                bind:value={institutionalId}
                pattern={"[A-Za-z0-9]{6,16}"}
                minlength="6"
                maxlength="16"
                required
              />
            </Field>
          </div>
          <div class="pair">
            <Field label="聯絡電話">
              <input
                type="tel"
                autocomplete="tel"
                bind:value={phone}
                minlength="8"
                maxlength="24"
                pattern={"[+0-9 \\(\\)\\-]+"}
                required
              />
            </Field>
            <Field label="系所 / 單位">
              <input
                autocomplete="organization"
                bind:value={department}
                minlength="1"
                maxlength="100"
                required
              />
            </Field>
          </div>
          <div>
            <Button variant="primary" size="lg" type="submit" disabled={busy}
              >{busy ? "正在儲存…" : "完成資料並啟用借用 →"}</Button
            >
          </div>
        </form>
      </section>
      <aside class="card side">
        <Light tone="ok" label="學校帳號已確認" />
        <p>
          你的 Google
          帳號已通過學校信箱驗證。請填寫真實姓名、校園證號與聯絡資料。
        </p>
        <Button variant="secondary" href="/">先查詢教室</Button>
      </aside>
    </div>
  {:else if !$profile}
    <EmptyState
      icon="user"
      title="請先登入學校 Google 帳號"
      body="登入後可完成基本資料、確認借用資格。"
    >
      {#snippet actions()}<Button variant="primary" href="/login"
          >使用學校 Google 登入</Button
        >{/snippet}
    </EmptyState>
  {:else}
    <!-- 2 × 2: 基本資料 | 借用資格 share a height; 推播 | 查詢教室 below. -->
    <div class="grid pairs">
      <section class="card" aria-labelledby="profile-title">
        <span class="eyebrow">PROFILE・基本資料</span>
        <h2 id="profile-title">{$profile.name}</h2>
        <dl class="facts">
          <dt>校園證號</dt>
          <dd class="figure id">{$profile.institutional_id}</dd>
          <dt>學校 Google 信箱</dt>
          <dd>{$profile.email}</dd>
          <dt>聯絡電話</dt>
          <dd>{$profile.phone}</dd>
          <dt>系所 / 單位</dt>
          <dd>{$profile.department}</dd>
          <dt>帳號角色</dt>
          <dd>{$profile.role === "admin" ? "系統管理員" : "借用人"}</dd>
        </dl>
        <p class="hint">
          目前無法在線上修改基本資料；如聯絡資料有誤，請聯絡平台管理員協助處理。
        </p>
      </section>
      <section class="card" aria-labelledby="eligibility-title">
        <span class="eyebrow">ELIGIBILITY・借用資格</span>
        <h2 id="eligibility-title" class="sr-only">借用資格</h2>
        {#if eligibility?.eligible}
          <Light tone="ok" label="可以借用" size="md" />
        {:else}
          <Light
            tone="busy"
            label={eligibility?.reason || "尚未完成校園身分驗證"}
          />
        {/if}
        <div class="meter-row">
          <span>違規點數（滿 3 點暫停借用）</span>
          <span class="figure-unit"
            ><b class="figure pts">{points}</b><span>/ 3 點</span></span
          >
        </div>
        <div
          class="meter"
          role="meter"
          aria-label="違規點數"
          aria-valuemin="0"
          aria-valuemax="3"
          aria-valuenow={points}
        >
          {#each [0, 1, 2] as index (index)}
            <span class:filled={index < points}></span>
          {/each}
        </div>
        <dl class="facts tight">
          <dt>身分驗證</dt>
          <dd>{$profile.verified ? "已完成" : "待驗證"}</dd>
          <dt>帳號狀態</dt>
          <dd>{$profile.suspended ? "已停權" : "正常"}</dd>
        </dl>
        {#if $profile.suspended}<p class="hint">
            違規累計 3 點會暫停借用資格，請聯絡管理員處理。
          </p>{/if}
      </section>

      <section class="card" aria-labelledby="push-title">
        <span class="eyebrow">NOTIFY・推播通知</span>
        <h2 id="push-title" class="sr-only">推播通知</h2>
        <p class="lead">
          開啟後，借用審核結果會推播到這台裝置，關掉網頁也收得到。每台裝置分開設定。
        </p>
        <PushSwitch ondone={toast} onerror={(text) => (error = text)} />
      </section>
      {#if !$profile.verified}
        <section class="card next" aria-labelledby="verify-title">
          <span class="eyebrow">VERIFY・校園身分驗證</span>
          <h2 id="verify-title">完成校園身分驗證</h2>
          <p class="lead">請輸入你在基本資料中登記的學生或教職員證號。</p>
          <form
            class="form"
            onsubmit={(event) => {
              event.preventDefault();
              void verify();
            }}
          >
            <Field label="校園證號">
              <input
                bind:value={institutionalId}
                pattern={"[A-Za-z0-9]{6,16}"}
                maxlength="16"
                required
              />
            </Field>
            <div>
              <Button variant="primary" type="submit" disabled={busy}
                >{busy ? "正在驗證…" : "確認校園身分"}</Button
              >
            </div>
          </form>
        </section>
      {:else}
        <div class="next">
          <Button variant="primary" href="/">查詢教室 →</Button>
        </div>
      {/if}
    </div>
  {/if}
</div>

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
    display: flex;
    align-items: center;
    gap: 12px;
    margin: 0;
    padding: 12px 16px;
    background: var(--lamp-busy-halo);
    color: var(--lamp-busy-text);
    border-left: 4px solid var(--lamp-busy);
    font-weight: 700;
  }
  .flash button {
    margin-left: auto;
    border: 1px solid currentColor;
    border-radius: var(--radius);
    background: var(--paper);
    color: inherit;
    font: inherit;
    padding: 4px 12px;
    cursor: pointer;
  }
  .grid {
    display: grid;
    grid-template-columns: minmax(0, 1fr) 380px;
    gap: 32px;
    align-items: start;
  }
  .card {
    display: flex;
    flex-direction: column;
    gap: 14px;
    padding: 24px 28px;
    background: var(--paper);
    border: var(--border) solid var(--board);
  }
  .side {
    border-left-width: 8px;
  }
  .side p {
    margin: 0;
    color: var(--text-soft);
  }
  .grid.pairs {
    align-items: stretch;
    row-gap: 20px;
  }
  /* Under 借用資格, right after it: not stretched to the push card. */
  .next {
    align-self: start;
  }
  .next > :global(*) {
    width: 100%;
  }
  h2 {
    margin: 0;
    font-size: 26px;
    font-weight: 900;
    line-height: 1.3;
    letter-spacing: 0;
  }
  .lead {
    margin: 0;
    color: var(--text-soft);
  }
  .form {
    display: flex;
    flex-direction: column;
    gap: 18px;
  }
  .pair {
    display: grid;
    grid-template-columns: 1fr 1fr;
    gap: 18px;
  }
  .facts {
    display: grid;
    grid-template-columns: 140px minmax(0, 1fr);
    gap: 12px 16px;
    margin: 0;
    padding-top: 14px;
    border-top: 1px solid var(--line);
  }
  .facts dt {
    font-size: 14px;
    font-weight: 700;
    color: var(--text-muted);
  }
  .facts dd {
    margin: 0;
    overflow-wrap: anywhere;
  }
  .facts .id {
    font-size: 22px;
  }
  .facts.tight {
    grid-template-columns: 96px minmax(0, 1fr);
  }
  .meter-row {
    display: flex;
    align-items: baseline;
    justify-content: space-between;
    gap: 12px;
    font-size: 14px;
    color: var(--text-soft);
  }
  .pts {
    font-size: 30px;
  }
  .meter {
    display: grid;
    grid-template-columns: repeat(3, 1fr);
    gap: 4px;
  }
  .meter span {
    height: 10px;
    background: var(--sand-deep);
  }
  .meter span.filled {
    background: var(--lamp-busy);
  }
  .hint {
    margin: 0;
    font-size: 13px;
    color: var(--text-muted);
  }
  /* Phone: one column in reading order, form pairs one per line. */
  @media (max-width: 720px) {
    .grid {
      grid-template-columns: minmax(0, 1fr);
      gap: 20px;
    }
    .card {
      padding: 20px 16px;
    }
    .pair {
      grid-template-columns: minmax(0, 1fr);
    }
    /* Label over value, so an email keeps its whole line. */
    .facts,
    .facts.tight {
      grid-template-columns: minmax(0, 1fr);
      gap: 2px;
    }
    .facts dd {
      margin-bottom: 10px;
    }
    .facts dd:last-of-type {
      margin-bottom: 0;
    }
    h2 {
      font-size: 22px;
    }
  }
</style>
