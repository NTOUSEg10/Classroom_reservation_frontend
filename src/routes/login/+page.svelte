<script lang="ts">
  import { signInWithGoogle, message, identity } from "$lib/api";
  import Button from "$lib/ui/Button.svelte";
  import PageTitle from "$lib/ui/PageTitle.svelte";
  let busy = $state(false);
  let error = $state("");
  async function login() {
    busy = true;
    error = "";
    try {
      await signInWithGoogle();
    } catch (cause) {
      error = message(cause);
      busy = false;
    }
  }
</script>

<svelte:head><title>學校 Google 登入 | 海大教室借用平台</title></svelte:head>

<PageTitle eyebrow="SIGN IN・登入" title="登入借用系統" />

<div class="split">
  <section class="board" aria-label="服務簡介">
    <span class="tag figure">NTOU ROOMS</span>
    <p class="name">海大<br />教室借用</p>
    <p class="intro">查空教室、線上申請、審核結果即時推播。</p>
    <dl class="stats">
      <div>
        <dd class="figure-unit">
          <b class="figure">08–22</b><span>時</span>
        </dd>
        <dt>開放時段</dt>
      </div>
      <div>
        <dd class="figure-unit"><b class="figure">90</b><span>天</span></dd>
        <dt>最遠可預約</dt>
      </div>
      <div>
        <dd class="figure-unit">
          <b class="figure">0.5–8</b><span>小時</span>
        </dd>
        <dt>每筆借用長度</dt>
      </div>
    </dl>
  </section>

  <section class="card" aria-labelledby="signin-title">
    <h2 id="signin-title">使用學校 Google 帳號</h2>
    <p>
      請使用以 <strong>@email.ntou.edu.tw</strong>
      結尾的學校帳號登入。第一次登入需補上姓名、電話、系所與證號。
    </p>
    {#if $identity}
      <p class="signed" role="status">
        你已登入為 {$identity.email}。<a href="/account"
          >{$identity.onboarding_required ? "完成基本資料 →" : "前往帳號 →"}</a
        >
      </p>
    {/if}
    {#if error}<p class="flash" role="alert">{error}</p>{/if}
    <Button variant="primary" size="lg" onclick={login} disabled={busy}
      >{busy ? "正在前往 Google…" : "使用學校 Google 帳號登入"}</Button
    >
    <p class="hint">
      登入由 Google 與 Supabase 驗證，平台不接收你的 Google 密碼。非學校網域的
      Google 帳號無法使用本系統。
    </p>
    <a class="skip" href="/">先不登入，查詢空教室 →</a>
  </section>
</div>

<style>
  .split {
    display: grid;
    grid-template-columns: minmax(0, 1fr) minmax(0, 1fr);
    margin-top: 24px;
    border: var(--border) solid var(--board);
  }
  .board {
    display: flex;
    flex-direction: column;
    gap: 16px;
    padding: 36px 40px;
    background: var(--board);
    color: var(--paper);
  }
  .tag {
    align-self: flex-start;
    padding: 4px 10px;
    background: var(--gold);
    color: var(--on-gold);
    font-size: 14px;
    letter-spacing: 0.2em;
  }
  .name {
    margin: 0;
    font-size: 56px;
    font-weight: 900;
    line-height: 1.1;
  }
  .intro {
    margin: 0;
    color: var(--board-muted);
  }
  .stats {
    display: grid;
    grid-template-columns: repeat(3, auto);
    justify-content: start;
    gap: 32px;
    margin: auto 0 0;
    padding-top: 20px;
    border-top: 1px solid var(--board-line);
  }
  .stats div {
    display: flex;
    flex-direction: column;
    gap: 4px;
  }
  .stats dd {
    margin: 0;
    color: var(--gold);
  }
  .stats .figure {
    font-size: 36px;
  }
  .stats dt {
    font-size: 13px;
    color: var(--board-muted);
  }
  .card {
    display: flex;
    flex-direction: column;
    align-items: flex-start;
    gap: 18px;
    padding: 36px 40px;
    background: var(--paper);
  }
  h2 {
    margin: 0;
    font-size: 26px;
    font-weight: 900;
    line-height: 1.3;
    letter-spacing: 0;
  }
  .card p {
    margin: 0;
    color: var(--text-soft);
  }
  .card strong {
    color: var(--text);
    font-family: var(--font-figure);
    font-size: 1.1em;
  }
  .signed {
    padding: 10px 14px;
    background: var(--lamp-ok-halo);
    border-left: 4px solid var(--lamp-ok);
    color: var(--lamp-ok-text);
    font-weight: 700;
  }
  .signed a {
    text-decoration: underline;
    text-underline-offset: 3px;
  }
  .flash {
    padding: 10px 14px;
    background: var(--lamp-busy-halo);
    border-left: 4px solid var(--lamp-busy);
    color: var(--lamp-busy-text);
    font-weight: 700;
  }
  .hint {
    font-size: 13px;
  }
  .skip {
    margin-top: auto;
    color: var(--gold-text);
    font-weight: 700;
    text-decoration: underline;
    text-underline-offset: 4px;
  }
  /* Phone: brand panel over the sign-in card, both tighter. */
  @media (max-width: 720px) {
    .split {
      grid-template-columns: minmax(0, 1fr);
    }
    .board,
    .card {
      padding: 24px 20px;
    }
    .name {
      font-size: 40px;
    }
    .stats {
      gap: 16px;
    }
    .stats dd {
      white-space: nowrap;
    }
    .stats .figure {
      font-size: 28px;
    }
    h2 {
      font-size: 22px;
    }
  }
</style>
