<script lang="ts">
  import { tooltip } from "./tip";
  import Icon from "#lib/components/Icon.svelte";
  import Bone from "./Bone.svelte";
  let {
    path,
    signedIn,
    isAdmin = false,
    unread = 0,
    userName = "",
    userRole = "",
    demo = false,
    userLoading = false,
    onlogout,
    offline = "",
    onreconnect,
  }: {
    path: string;
    signedIn: boolean;
    isAdmin?: boolean;
    unread?: number;
    userName?: string;
    userRole?: string;
    demo?: boolean;
    /** Signed in, profile not back yet: the name line is a placeholder. */
    userLoading?: boolean;
    onlogout?: () => void;
    /** Connection lost: the message, shown on the red tag's tooltip. */
    offline?: string;
    onreconnect?: () => void;
  } = $props();

  const items = $derived(
    [
      {
        href: "/",
        label: "查詢教室",
        on: path === "/" || path.startsWith("/rooms"),
        show: true,
      },
      {
        href: "/reservations",
        label: "我的借用",
        on: path.startsWith("/reservations"),
        show: signedIn,
      },
      {
        href: "/notifications",
        label: "通知",
        on: path.startsWith("/notifications"),
        show: signedIn,
        count: unread,
      },
      {
        href: "/admin",
        label: "管理後台",
        on: path.startsWith("/admin"),
        show: signedIn && isAdmin,
      },
    ].filter((item) => item.show),
  );
  const accountOn = $derived(path.startsWith("/account"));
</script>

<header class="app-header">
  <a class="logo" href="/">
    <!-- The site mark (as favicon.svg): a college gable over the sea. -->
    <svg class="mark" viewBox="8 10 48 46" aria-hidden="true"
      ><path d="M12 26L32 13l20 13z" fill="var(--gold)" /><path
        d="M18 30v13M27 30v13M37 30v13M46 30v13"
        stroke="var(--paper)"
        stroke-width="4.5"
        stroke-linecap="round"
      /><path
        d="M8 52c4-4 8-4 12 0s8 4 12 0 8-4 12 0 8 4 12 0"
        fill="none"
        stroke="var(--gold)"
        stroke-width="4"
        stroke-linecap="round"
      /></svg
    >
    <span class="brand-text">
      <strong>海大教室借用</strong>
      <span class="sub">NTOU ROOMS</span>
    </span>
  </a>
  <nav aria-label="主選單">
    {#each items as item (item.href)}
      <a
        class="nav-item"
        class:on={item.on}
        href={item.href}
        aria-current={item.on ? "page" : undefined}
        >{item.label}{#if item.count}<span
            class="count figure"
            aria-label="{item.count} 則未讀">{item.count}</span
          >{/if}</a
      >
    {/each}
  </nav>
  <div class="side">
    {#if offline}
      <button
        type="button"
        class="offline"
        aria-describedby="offline-note"
        onclick={onreconnect}
        ><span class="long">連線中斷</span><span class="short">斷線</span><span
          class="demo-note offline-note"
          id="offline-note"
          role="tooltip">{offline}・點擊重新連線</span
        ></button
      >
    {/if}
    {#if demo}
      <!-- Sits before the account controls: arriving late (config is
           fetched) it takes the menu's spare room, so nothing moves. -->
      <button type="button" class="demo" aria-describedby="demo-note"
        >DEMO<span class="demo-note" id="demo-note" role="tooltip"
          >此環境使用示範教室資料；位置尚未經校方確認。</span
        ></button
      >
    {/if}
    {#if signedIn}
      <a
        class="account"
        class:on={accountOn}
        href="/account"
        aria-current={accountOn ? "page" : undefined}
        use:tooltip={`帳號與基本資料`}
      >
        <Icon name="user" size={18} />
        <span class="who"
          ><span class="label">帳號</span>{#if userLoading}<span
              class="name bone-line"
              aria-label="載入帳號資料"><Bone w={84} h={10} dark /></span
            >{:else}<span class="name"
              >{userName || "Google 帳號"}{userRole
                ? `・${userRole}`
                : ""}</span
            >{/if}</span
        >
      </a>
      <button class="logout" type="button" onclick={onlogout}>登出</button>
    {:else}
      <a class="login" href="/login">登入</a>
    {/if}
  </div>
</header>

<style>
  .app-header {
    position: sticky;
    top: 0;
    z-index: var(--z-header);
    min-height: var(--header-height);
    display: flex;
    align-items: stretch;
    gap: 0 40px;
    padding: 0 var(--page-pad-x);
    background: var(--board);
    color: var(--paper);
    font-family: var(--font-body);
  }
  a {
    color: inherit;
    text-decoration: none;
  }
  .demo {
    position: relative;
    align-self: center;
    padding: 1px 5px;
    border: 0;
    border-radius: 0;
    background: var(--gold);
    color: var(--on-gold);
    font-family: var(--font-figure);
    font-size: 11px;
    font-weight: 700;
    letter-spacing: 0.12em;
    line-height: 1.4;
    cursor: help;
  }
  .demo-note {
    position: absolute;
    top: calc(100% + 10px);
    right: 0;
    padding: 8px 12px;
    background: var(--gold-pale);
    color: var(--gold-deep);
    border: 1px solid var(--gold-line);
    font-family: var(--font-body);
    font-size: 13px;
    font-weight: 700;
    letter-spacing: 0;
    white-space: nowrap;
    opacity: 0;
    visibility: hidden;
    transition:
      opacity var(--duration-fast) var(--ease-out),
      visibility var(--duration-fast);
  }
  .offline {
    position: relative;
    align-self: center;
    padding: 1px 6px;
    border: 0;
    border-radius: 0;
    background: var(--lamp-busy);
    color: var(--paper);
    font-family: var(--font-body);
    font-size: 12px;
    font-weight: 700;
    line-height: 1.5;
    white-space: nowrap;
    cursor: pointer;
  }
  .offline .short {
    display: none;
  }
  .offline-note {
    background: var(--paper);
    color: var(--lamp-busy);
    border-color: var(--lamp-busy);
  }
  .offline:hover .demo-note,
  .offline:focus-visible .demo-note,
  .demo:hover .demo-note,
  .demo:focus-visible .demo-note {
    opacity: 1;
    visibility: visible;
  }
  .offline:focus-visible,
  .demo:focus-visible {
    outline: 3px solid var(--paper);
    outline-offset: 2px;
  }
  .logo {
    display: flex;
    align-items: center;
    gap: 12px;
  }
  .mark {
    flex: none;
    width: 34px;
    height: 34px;
    overflow: visible;
  }
  .brand-text {
    display: flex;
    flex-direction: column;
    line-height: 1.1;
    white-space: nowrap;
  }
  .brand-text strong {
    font-size: 17px;
    font-weight: 900;
    letter-spacing: 0.04em;
  }
  .sub {
    font-family: var(--font-figure);
    font-size: 12px;
    letter-spacing: 0.2em;
    color: var(--board-muted);
  }
  /* No gap: the four bars join into one rule; each still lights alone.
     Never wraps: when room runs out the whole menu takes its own row. */
  nav {
    flex: 1 0 auto;
    display: flex;
  }
  .nav-item,
  .account {
    display: flex;
    align-items: center;
    gap: 8px;
    padding: 0 18px; /* +2px each side for the gap that went */
    border-top: 3px solid transparent;
    border-bottom: 3px solid var(--board-rule);
    color: var(--board-muted);
    white-space: nowrap;
    transition:
      color var(--duration-fast) var(--ease-out),
      border-color var(--duration-fast) var(--ease-out);
  }
  /* Every header button stands on a grey-blue bar; hover lights it the
     gold of the current page. */
  .nav-item:hover,
  .account:hover {
    color: var(--paper);
    border-bottom-color: var(--gold-hover);
  }
  .nav-item.on,
  .account.on {
    color: var(--paper);
    font-weight: 700;
    border-bottom-color: var(--gold);
  }
  .count {
    background: var(--gold);
    color: var(--on-gold);
    font-size: 13px;
    padding: 2px 6px;
  }
  .side {
    display: flex;
    align-items: stretch;
    gap: 10px;
    font-size: 14px;
  }
  .account {
    color: var(--paper);
    padding: 0 14px;
  }
  .who {
    display: flex;
    flex-direction: column;
    line-height: 1.2;
  }
  .label {
    font-weight: 700;
  }
  .name {
    max-width: 180px;
    overflow: hidden;
    text-overflow: ellipsis;
    font-size: 12px;
    color: var(--board-muted);
  }
  /* Same height as the text line it stands in for. */
  .bone-line {
    display: flex;
    align-items: center;
    height: 1.2em;
  }
  .logout,
  .login {
    align-self: center;
    background: transparent;
    color: var(--paper);
    border: 1px solid var(--board-line);
    border-radius: var(--radius);
    padding: 8px 14px;
    font: inherit;
    cursor: pointer;
    white-space: nowrap;
  }
  .login {
    background: var(--gold);
    color: var(--on-gold);
    border-color: var(--gold);
    font-weight: 700;
  }
  a:focus-visible,
  button:focus-visible {
    outline: 3px solid var(--gold);
    outline-offset: -3px;
  }
  /* Small laptop: still one row, with the slack taken out. */
  @media (max-width: 1160px) {
    .app-header {
      column-gap: 20px;
    }
    .nav-item {
      padding: 0 12px;
    }
    .name {
      max-width: 120px;
    }
    .offline .long {
      display: none;
    }
    .offline .short {
      display: inline;
    }
  }
  /* Tablet: brand and account on top, the menu on a second row (no hidden
     hamburger: four items fit). --header-height in tokens.css switches at
     the same width. */
  @media (max-width: 960px) {
    .app-header {
      display: grid;
      grid-template-columns: minmax(0, 1fr) auto;
      grid-template-rows: 54px 46px;
      gap: 0;
    }
    nav {
      grid-column: 1 / -1;
      grid-row: 2;
      margin: 0 calc(-1 * var(--page-pad-x));
      padding: 0 var(--page-pad-x);
      border-top: 1px solid var(--board-line);
    }
    .nav-item {
      padding: 0 18px;
    }
  }
  /* Phone: the menu spans the full width and the account name goes. */
  @media (max-width: 720px) {
    .app-header {
      padding: 0 12px;
    }
    .logo {
      gap: 10px;
      min-width: 0;
    }
    .mark {
      width: 30px;
      height: 30px;
    }
    .brand-text strong {
      font-size: 16px;
    }
    nav {
      margin: 0 -12px;
      padding: 0;
      overflow-x: auto;
      scrollbar-width: none;
    }
    nav::-webkit-scrollbar {
      display: none;
    }
    .nav-item {
      flex: 1 0 auto;
      justify-content: center;
      padding: 0 12px;
      font-size: 15px;
    }
    .side {
      gap: 8px;
      align-items: center;
    }
    /* The account keeps its icon and label; the name moves to /account. */
    .account {
      align-self: stretch;
      padding: 0 8px;
    }
    .who .name {
      display: none;
    }
    .logout,
    .login {
      padding: 6px 12px;
    }
    .demo-note {
      white-space: normal;
      width: min(280px, calc(100vw - 24px));
    }
  }
  /* Smallest phones: keep the brand on one line. */
  @media (max-width: 380px) {
    .logo {
      gap: 6px;
    }
    .brand-text strong {
      font-size: 14px;
      letter-spacing: 0;
    }
    .sub {
      letter-spacing: 0.1em;
    }
    .side {
      gap: 4px;
    }
    /* No room for both tags: the lost connection matters more. */
    .offline + .demo {
      display: none;
    }
    .account {
      gap: 4px;
      padding: 0 4px;
    }
    .logout,
    .login {
      padding: 6px 8px;
    }
  }
</style>
