<script lang="ts">
  import PointsMeter from "#lib/ui/PointsMeter.svelte";
  import { checks, pointToButton } from "#lib/ui/tip.ts";
  import { onMount } from "svelte";
  import {
    initialize,
    identity,
    config,
    session,
    profile,
    api,
    json,
    message,
    refreshIdentity,
    updateProfile,
  } from "#lib/api.ts";
  import type {
    AcademicAffiliation,
    Eligibility,
    Profile,
  } from "#lib/types.ts";
  import Button from "#lib/ui/Button.svelte";
  import ConfirmModal from "#lib/ui/ConfirmModal.svelte";
  import EmptyState from "#lib/ui/EmptyState.svelte";
  import Field from "#lib/ui/Field.svelte";
  import Light from "#lib/ui/Light.svelte";
  import PageTitle from "#lib/ui/PageTitle.svelte";
  import LoadingShape from "#lib/ui/LoadingShape.svelte";
  import { showToast } from "#lib/ui/toast.ts";
  import PushSwitch from "#lib/ui/PushSwitch.svelte";
  import Select from "#lib/ui/Select.svelte";

  interface AffiliationFields {
    department: string;
    program: string;
    year?: number;
    className: string;
    departmentError: string;
    programError: string;
  }

  const departmentSearchKeywords: Record<string, string> = {
    資訊工程學系: "資工 資工系",
    航運管理學系: "航管 航管系",
  };

  let loading = $state(true);
  let busy = $state(false);
  let error = $state(""); // loading failed: shown in place of the cards
  let eligibility = $state<Eligibility | null>(null);
  let name = $state("");
  let phone = $state("");
  let registrationAffiliation = $state(emptyAffiliation());
  let institutionalId = $state("");

  let originalProfile = $state<Profile | null>(null);
  let editedName = $state("");
  let editedPhone = $state("");
  let editedAffiliation = $state(emptyAffiliation());
  let savingProfile = $state(false);
  let profileEditError = $state("");
  const editingProfile = $derived(
    originalProfile !== null && originalProfile.id === $profile?.id,
  );
  const nameChanged = $derived(editedName.trim() !== originalProfile?.name);
  const phoneChanged = $derived(editedPhone.trim() !== originalProfile?.phone);
  const departments = $derived(Object.keys($config?.department_programs ?? {}));
  const departmentOptions = $derived(
    departments.map((department) => ({
      value: department,
      label: department,
      keywords: departmentSearchKeywords[department],
    })),
  );
  const staffProgram = $derived($config?.staff_program);
  const affiliationChanged = $derived(
    originalProfile !== null &&
      (editedAffiliation.department !== originalProfile.department ||
        editedAffiliation.program !== (originalProfile.study_program ?? "") ||
        editedAffiliation.year !== (originalProfile.study_year ?? undefined) ||
        editedAffiliation.className.trim() !==
          (originalProfile.class_name ?? "")),
  );
  const profileChanged = $derived(
    nameChanged || phoneChanged || affiliationChanged,
  );

  const points = $derived(eligibility?.violation_points ?? 0);

  onMount(() => {
    void load();
  });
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
    if (busy) return;
    const affiliation = readAffiliation(registrationAffiliation);
    if (!affiliation) return;
    busy = true;
    try {
      await api("/auth/register", {
        method: "POST",
        body: json({
          name: name.trim(),
          phone: phone.trim(),
          affiliation,
          institutional_id: institutionalId.trim(),
        }),
      });
      if (await load()) showToast("基本資料已完成，你現在可以提出借用申請。");
    } catch (cause) {
      // Not any field's fault: floated on the button that sent it.
      void pointToButton(".form button[type='submit']", message(cause));
    } finally {
      busy = false;
    }
  }
  function emptyAffiliation(): AffiliationFields {
    return {
      department: "",
      program: "",
      year: undefined,
      className: "",
      departmentError: "",
      programError: "",
    };
  }

  function changeDepartment(fields: AffiliationFields, department: string) {
    if (department === fields.department) return;
    Object.assign(fields, emptyAffiliation(), { department });
  }

  function changeStudyProgram(fields: AffiliationFields, program: string) {
    if (program === fields.program) return;
    fields.program = program;
    fields.programError = "";
    fields.year = undefined;
    fields.className = "";
  }

  function readAffiliation(
    fields: AffiliationFields,
  ): AcademicAffiliation | undefined {
    if (!fields.department) {
      fields.departmentError = "請選擇系所／單位";
      return;
    }
    if (!fields.program) {
      fields.programError = "請選擇學制";
      return;
    }
    const isStudent = fields.program !== staffProgram;
    return {
      department: fields.department,
      program: fields.program,
      year: isStudent ? (fields.year ?? null) : null,
      class_name: isStudent ? fields.className.trim() || null : null,
    };
  }

  function startProfileEdit() {
    if (!$profile) return;
    originalProfile = $profile;
    editedName = $profile.name;
    editedPhone = $profile.phone;
    editedAffiliation = {
      ...emptyAffiliation(),
      department: $profile.department,
      program: $profile.study_program ?? "",
      year: $profile.study_year ?? undefined,
      className: $profile.class_name ?? "",
    };
    profileEditError = "";
  }

  function closeProfileEdit() {
    originalProfile = null;
    editedName = "";
    editedPhone = "";
    editedAffiliation = emptyAffiliation();
    profileEditError = "";
  }

  async function saveProfile() {
    if (!editingProfile || savingProfile || !profileChanged) return;
    const affiliation = affiliationChanged
      ? readAffiliation(editedAffiliation)
      : undefined;
    if (affiliationChanged && !affiliation) return;
    const owner = $session?.user.id;
    savingProfile = true;
    profileEditError = "";
    try {
      const saved = await updateProfile({
        name: nameChanged ? editedName.trim() : undefined,
        phone: phoneChanged ? editedPhone.trim() : undefined,
        affiliation,
      });
      if (saved) {
        closeProfileEdit();
        showToast("基本資料已更新。");
      }
    } catch (cause) {
      if ($session?.user.id === owner) profileEditError = message(cause);
    } finally {
      savingProfile = false;
    }
  }

  async function verify() {
    busy = true;
    try {
      await api("/me/verify", {
        method: "POST",
        body: json({ institutional_id: institutionalId.trim() }),
      });
      if (await load()) showToast("校園身分驗證完成，你現在可以提出借用申請。");
    } catch (cause) {
      // Not any field's fault: floated on the button that sent it.
      void pointToButton(".form button[type='submit']", message(cause));
    } finally {
      busy = false;
    }
  }
</script>

<svelte:head><title>帳號與基本資料 | 海大教室借用平台</title></svelte:head>

{#snippet affiliationFields(
  fields: AffiliationFields,
  disabled: boolean,
  yearRequired: boolean,
  pairSelectors = false,
)}
  {@const programs = departments.includes(fields.department)
    ? $config?.department_programs?.[fields.department]
    : undefined}
  {@const programOptions = [
    ...(programs ?? []),
    ...(staffProgram ? [staffProgram] : []),
  ].map((program) => ({ value: program, label: program }))}
  <div class={pairSelectors ? "pair" : "affiliation-selects"}>
    <Select
      label="系所／單位"
      options={departmentOptions}
      value={fields.department}
      placeholder={fields.department
        ? fields.department + "（原有資料）"
        : "請選擇系所／單位"}
      disabled={disabled || !departmentOptions.length}
      searchable
      visibleRows={5}
      searchPlaceholder="搜尋系所名稱，例如 資訊或資工"
      error={fields.departmentError}
      onchange={(department) => changeDepartment(fields, department)}
    />
    <Select
      label="學制"
      options={programOptions}
      value={fields.program}
      placeholder={programs ? "請選擇學制" : "請先選擇系所／單位"}
      disabled={disabled || !programs}
      error={fields.programError}
      onchange={(program) => changeStudyProgram(fields, program)}
    />
  </div>
  {#if fields.program && fields.program !== staffProgram}
    {@const validYear =
      fields.year !== undefined &&
      Number.isInteger(fields.year) &&
      fields.year >= 1 &&
      fields.year <= 32767}
    <div class="pair">
      <Field label="年級" hint="填寫實際年級，延畢可填 5 以上。">
        <input
          type="number"
          inputmode="numeric"
          bind:value={fields.year}
          min="1"
          max="32767"
          step="1"
          placeholder="例如 5"
          {disabled}
          required={yearRequired}
        />
      </Field>
      <Field label="班級（選填）">
        <input
          bind:value={fields.className}
          maxlength="40"
          placeholder="例如 甲班"
          disabled={disabled || !validYear}
        />
      </Field>
    </div>
  {/if}
{/snippet}

<PageTitle eyebrow="ACCOUNT・帳號" title="帳號與基本資料" />

<div class="page">
  {#if loading}
    <LoadingShape kind="account" label="正在確認帳號資訊" />
  {:else if error}
    <EmptyState
      icon="user"
      tone="error"
      title="目前無法載入帳號資料"
      body={error}
    >
      {#snippet actions()}<Button variant="primary" onclick={load}
          >重新載入</Button
        >{/snippet}
    </EmptyState>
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
          use:checks
          onsubmit={(event) => {
            event.preventDefault();
            void register();
          }}
        >
          <div class="pair">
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
            <Field label="姓名">
              <input
                autocomplete="name"
                bind:value={name}
                minlength="1"
                maxlength="80"
                required
              />
            </Field>
          </div>
          <div class="pair">
            <Field label="校園證號" hint="學生或教職員證號，6–16 位英數字。">
              <input
                autocomplete="off"
                bind:value={institutionalId}
                pattern={"[A-Za-z0-9]{6,16}"}
                data-format="校園證號請輸入 6–16 位英文或數字"
                minlength="6"
                maxlength="16"
                required
              />
            </Field>
            <Field label="聯絡電話">
              <input
                type="tel"
                autocomplete="tel"
                bind:value={phone}
                minlength="8"
                maxlength="24"
                pattern={"[+0-9 \\(\\)\\-]+"}
                data-format="聯絡電話請輸入 8 碼以上的數字，可含 +、-、括號"
                required
              />
            </Field>
          </div>
          {@render affiliationFields(registrationAffiliation, busy, true, true)}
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
        <div class="profile-heading">
          <h2 id="profile-title">{$profile.name}</h2>
          <Button onclick={startProfileEdit}>編輯基本資料</Button>
        </div>
        <dl class="facts">
          <dt>校園證號</dt>
          <dd class="figure id">{$profile.institutional_id}</dd>
          <dt>學校 Google 信箱</dt>
          <dd>{$profile.email}</dd>
          <dt>聯絡電話</dt>
          <dd>{$profile.phone}</dd>
          <dt>系所 / 單位</dt>
          <dd>
            {$profile.department}
            {#if $profile.study_program}
              <span class="affiliation-detail">
                {$profile.study_program}{#if $profile.study_year}・{$profile.study_year}
                  年級{/if}{#if $profile.class_name}・{$profile.class_name}{/if}
              </span>
            {/if}
          </dd>
          <dt>帳號角色</dt>
          <dd>{$profile.role === "admin" ? "系統管理員" : "借用人"}</dd>
        </dl>
        <p class="hint">校園證號需更正時，請聯絡平台管理員。</p>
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
        <PointsMeter {points} />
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
        <PushSwitch
          ondone={(text) => showToast(text)}
          onerror={(text) => showToast(text, "error")}
        />
      </section>
      {#if !$profile.verified}
        <section class="card next" aria-labelledby="verify-title">
          <span class="eyebrow">VERIFY・校園身分驗證</span>
          <h2 id="verify-title">完成校園身分驗證</h2>
          <p class="lead">請輸入你在基本資料中登記的學生或教職員證號。</p>
          <form
            class="form"
            use:checks
            onsubmit={(event) => {
              event.preventDefault();
              void verify();
            }}
          >
            <Field label="校園證號">
              <input
                bind:value={institutionalId}
                pattern={"[A-Za-z0-9]{6,16}"}
                data-format="校園證號請輸入 6–16 位英文或數字"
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

<ConfirmModal
  open={editingProfile}
  title="編輯基本資料"
  confirmLabel="儲存"
  form="profile-edit"
  confirmDisabled={!profileChanged}
  busy={savingProfile}
  onclose={closeProfileEdit}
>
  {#if editingProfile}
    <form
      id="profile-edit"
      class="form"
      use:checks
      onsubmit={(event) => {
        event.preventDefault();
        void saveProfile();
      }}
    >
      <div class="pair">
        <Field label="姓名">
          <input
            bind:value={editedName}
            autocomplete="name"
            maxlength="80"
            disabled={savingProfile}
            required
          />
        </Field>
        <Field label="聯絡電話">
          <input
            type="tel"
            bind:value={editedPhone}
            autocomplete="tel"
            minlength={phoneChanged ? 8 : undefined}
            maxlength="24"
            pattern={phoneChanged ? "\\+?[0-9 \\(\\)\\-]+" : undefined}
            data-format="聯絡電話須為 8–24 個字元，可含空格、括號、連字號及開頭的 +"
            disabled={savingProfile}
            required={phoneChanged}
          />
        </Field>
      </div>
      {@render affiliationFields(
        editedAffiliation,
        savingProfile,
        affiliationChanged,
      )}
      {#if profileEditError}
        <p class="profile-error" role="alert">{profileEditError}</p>
      {/if}
    </form>
  {/if}
</ConfirmModal>

<style>
  .page {
    display: flex;
    flex-direction: column;
    gap: 20px;
    margin-top: 24px;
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
  .form,
  .affiliation-selects {
    display: flex;
    flex-direction: column;
    gap: 18px;
  }
  .profile-heading {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 12px;
  }
  .profile-heading h2 {
    min-width: 0;
    overflow-wrap: anywhere;
  }
  .profile-heading > :global(button) {
    flex-shrink: 0;
  }
  .profile-error {
    margin: 0;
    color: var(--danger);
  }
  .pair {
    display: grid;
    grid-template-columns: repeat(2, minmax(0, 1fr));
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
  .affiliation-detail {
    display: block;
    color: var(--text-muted);
    font-size: 14px;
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
