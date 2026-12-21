---
name: "海大教室借用平台"
description: "深海大藍看板＋金沙強調的公共指標風格，繁體中文教室借用介面"
colors:
  board: "#1F3460"
  board-muted: "#B8C6DD"
  board-line: "#5A6E95"
  gold: "#D9A441"
  on-gold: "#111111"
  gold-line: "#A87A22"
  gold-text: "#7A5212"
  gold-pale: "#F8EED8"
  gold-deep: "#5A3C0C"
  sand: "#F3EEE4"
  sand-deep: "#ECE7DC"
  paper: "#FFFFFF"
  text: "#141414"
  text-muted: "#5F5F5F"
  text-soft: "#3A3A3A"
  line: "#DADAD6"
  line-strong: "#BDBDB8"
  danger: "#B42318"
  lamp-ok: "#1E9E5A"
  lamp-ok-text: "#157A45"
  lamp-busy: "#D92D20"
  lamp-busy-text: "#B42318"
  lamp-wait: "#F07A1A"
  lamp-wait-text: "#B54708"
  lamp-use: "#2F6BD8"
  lamp-use-text: "#1F4FA8"
  lamp-off: "#9AA0A6"
  lamp-off-text: "#5F5F5F"
typography:
  page-title:
    fontFamily: "'Noto Sans TC', sans-serif"
    fontSize: "40px"
    fontWeight: 900
    lineHeight: 1.15
  eyebrow:
    fontFamily: "'Barlow Condensed', 'Noto Sans TC', sans-serif"
    fontSize: "15px"
    fontWeight: 600
    letterSpacing: ".22em"
  section-title:
    fontFamily: "'Noto Sans TC', sans-serif"
    fontSize: "20px"
    fontWeight: 700
  body:
    fontFamily: "'Noto Sans TC', sans-serif"
    fontSize: "16px"
    fontWeight: 400
    lineHeight: 1.65
  label:
    fontFamily: "'Barlow Condensed', 'Noto Sans TC', sans-serif"
    fontSize: "13px"
    letterSpacing: ".2em"
  figure-xl:
    fontFamily: "'Barlow Condensed', sans-serif"
    fontSize: "72px"
    fontWeight: 700
    lineHeight: 0.95
  figure-l:
    fontFamily: "'Barlow Condensed', sans-serif"
    fontSize: "42px"
    fontWeight: 700
    lineHeight: 1
  figure-m:
    fontFamily: "'Barlow Condensed', sans-serif"
    fontSize: "26px"
    fontWeight: 700
rounded:
  ui: "2px"
  lamp: "50%"
layout:
  page-max: "1360px"
  page-pad-x: "40px"
  page-pad-top: "40px"
  title-min-height: "88px"
  header-height: "68px"
motion:
  fast: "120ms"
  base: "200ms"
  slow: "320ms"
  ease-out: "cubic-bezier(.2,.8,.2,1)"
components:
  button-primary:
    backgroundColor: "{colors.gold}"
    textColor: "{colors.on-gold}"
    border: "2px solid {colors.board}"
    shadow: "0 4px 0 {colors.board}"
  button-secondary:
    backgroundColor: "{colors.paper}"
    textColor: "{colors.text}"
    border: "2px solid {colors.board}"
  button-board:
    backgroundColor: "{colors.board}"
    textColor: "{colors.paper}"
  button-danger:
    backgroundColor: "{colors.danger}"
    textColor: "{colors.paper}"
  chip-selected:
    backgroundColor: "{colors.gold-pale}"
    textColor: "{colors.gold-deep}"
    border: "2px solid {colors.gold-line}"
  segment-active:
    backgroundColor: "{colors.board}"
    textColor: "{colors.paper}"
    indicator: "inset 0 -4px 0 {colors.gold}"
  input:
    backgroundColor: "{colors.sand}"
    border-bottom: "3px solid {colors.board}"
    border-bottom-focus: "3px solid {colors.gold-line}"
  nav-current:
    indicator: "border-bottom 3px solid {colors.gold}"
  modal:
    border: "2px solid {colors.board}"
    shadow: "0 8px 0 {colors.board}"
    scrim: "rgba(15,24,48,.55)"
---

# Design System: 海大教室借用平台

## Overview

**Creative North Star：「公共指標看板」**

像車站、碼頭與大樓的指示牌：深海大藍看板、高對比粗體字、金沙標示重點、狀態以燈號呈現。介面硬朗、資訊一眼可讀，不走柔和卡片風。frontmatter 的值是規範；`src/lib/styles/tokens.css` 以同名 CSS 變數實作（`--board`、`--gold` …）。

示意稿：設計畫布「教室借用平台 UI 改版預覽：深海大藍＋金沙」（搜尋、教室詳情、我的借用、通知、帳號、管理後台、登入，以及色票與元件）。

**Key Characteristics**

- 深海大藍看板（頂部列、門牌、深色面板）＋米色工作底＋白色內容面。
- 金沙只當「底色」（主要按鈕、選中狀態、目前頁面），上面一律配深色字。
- 數字、教室代碼、時間用 Barlow Condensed 窄體；小標用「英文大寫拉開字距 ・ 中文」。
- 狀態一律是「燈號＋文字」，不只靠顏色。
- 幾乎直角（2px）、粗邊框（2px）、深藍實心陰影；不用柔和大陰影與漸層。

## Colors

### Board 深海大藍

- `board` `#1F3460`：頂部列、門牌代碼區、表格表頭、Modal 標題列、深色資訊面板。由校徽藍 `#365086` 同色相加深。
- `board-muted` `#B8C6DD`：看板上的次要文字（7.1:1）。
- `board-line` `#5A6E95`：看板上的外框（例如登出按鈕）。

### Gold 金沙

- `gold` `#D9A441`：只當底色：主要按鈕、目前頁面底線、選中日期上緣、分段按鈕指示條、未讀標籤。上面配 `on-gold` `#111111`（9:1）。
- `gold-line` `#A87A22`：淺色底上的線條、聚焦框、選取框、輸入框聚焦底線（≥3:1）。**淺色底上不要用 `gold` 畫線**，對比只有約 2.2:1。
- `gold-text` `#7A5212`：淺色底上的金色文字（小標、連結）。
- `gold-pale` `#F8EED8` ＋ `gold-deep` `#5A3C0C`：選中的標籤。

### Neutral

- `sand` `#F3EEE4`：頁面背景、輸入框底。`sand-deep` `#ECE7DC`：唯讀欄位。
- `paper` `#FFFFFF`：內容面板、卡片、表格。
- `text` `#141414`、`text-soft` `#3A3A3A`、`text-muted` `#5F5F5F`（在 sand 上 5.4:1）。
- `line` `#DADAD6`、`line-strong` `#BDBDB8`。

### Status lamps 燈號

| 狀態                 | 燈                          | 文字      | 用於                           |
| -------------------- | --------------------------- | --------- | ------------------------------ |
| 可借／已核准         | `lamp-ok` `#1E9E5A`         | `#157A45` | 空閒時段、approved             |
| 已占用／已拒絕       | `lamp-busy` `#D92D20`       | `#B42318` | 衝突、rejected                 |
| 審核中               | `lamp-wait` `#F07A1A`，慢閃 | `#B54708` | pending                        |
| 使用中               | `lamp-use` `#2F6BD8`        | `#1F4FA8` | checked_out（已交付鑰匙）      |
| 停用／已取消／已歸還 | `lamp-off` `#9AA0A6`        | `#5F5F5F` | 停用教室、cancelled、completed |

燈號旁一定有文字。時間軸上占用以斜線（紅＝已核准、橘＝審核中）表示，不只換底色。

## Typography

- 中文：Noto Sans TC 400／700／900（頁面標題 900、區塊標題 700、內文 400）。
- 數字與代碼：Barlow Condensed 500／600／700。**數字與中文單位分開排版**（數字用 Barlow，單位用 Noto 小一級），並以 baseline 對齊；混在同一個 Barlow 字串中的中文會改用另一字型，造成高低不齊。
- 兩者為 SIL OFL 1.1，經 `@fontsource` 自託管（符合 CSP `default-src 'self'`），授權文字放在 `static/licenses/`。中文以 unicode-range 分塊，瀏覽器只下載用到的分塊；不要改用單一完整檔或自行挑字子集（使用者輸入的姓名、事由可能缺字）。

| 層級            | 規格                                                               |
| --------------- | ------------------------------------------------------------------ |
| 頁面標題        | 40px／900／1.15                                                    |
| 小標（eyebrow） | Barlow 15px／600／字距 .22em，`gold-text`，格式「ENGLISH ・ 中文」 |
| 區塊標題        | 20px／700                                                          |
| 內文            | 16px／400／1.65                                                    |
| 欄位標籤        | Barlow 13px／字距 .2em，`text-muted`                               |
| 大數字          | Barlow 72／42／26px／700                                           |

## Layout

- 頂部列高 68px，`position: sticky; top: 0`，永遠貼齊上緣。導覽：查詢教室、我的借用、通知（未讀數字）、管理後台（管理員）；右側「帳號」在「登出」左邊。訪客只有「登入」。
- 內容最寬 1360px，左右 40px，頂部列下方 40px。
- **每一頁的標題區（小標＋標題，右側可放一個動作）高度固定 88px**，所以標題在每頁都落在同一個位置。
- 電腦版優先；主要分欄用 `flex-wrap` ＋ 基準寬度，手機自然堆疊。
- 搜尋頁右側固定保留地圖區塊（室內地圖之後實作）。

## Shapes & Elevation

- 圓角 2px（燈號為圓形）。主要容器 2px `board` 實線框。
- 層次用色塊與實心陰影，不用模糊陰影：按鈕 `0 4px 0 board`、卡片 hover `0 6px 0 board`、Modal `0 8px 0 board`。
- 按下回饋：`translateY(2px)`。

## Components

- **Button**：primary（金沙底黑字＋深藍框＋實心陰影）、secondary（白底深藍框）、board（深藍底白字，用於核准）、danger（紅底白字）、disabled（灰底虛線框）。
- **Light**：燈號＋文字；pending 慢閃。
- **DoorPlate**：教室卡片。左側深藍門牌（ROOM 標籤、Barlow 大字代碼、系館・樓層），右側名稱、燈號、容量、設備標籤、08–22 小時間軸、動作。
- **ToggleChip**：未選白底灰框「＋」；選中 `gold-pale` 底、`gold-line` 框、「✓」。
- **Segmented**：深藍 2px 外框；選中深藍底白字＋底部 4px 金沙指示條。
- **DateStrip**：一排日期方塊（週幾＋Barlow 日期）；選中深藍底＋上緣金沙。
- **Field**：sand 底、底線式輸入框；聚焦底線轉 `gold-line`。
- **Tabs**：底線分頁，選中深藍底＋金沙指示條。
- **SlotPicker**：08:00–22:00 每格 30 分鐘；點開始再點結束；30 分鐘至 8 小時；快速長度按鈕；預設不預選；已核准重疊與超過 8 小時為錯誤，審核中重疊為提醒。
- **ConfirmModal**：瀏覽器內建 `<dialog>`（`showModal()`，Esc 關閉、焦點鎖定）。深藍標題列＋sand 摘要區列出「要處理的是哪一筆」＋動作按鈕。**所有確認、審核、取消類動作一律用 Modal**；拒絕需填原因（至少 2 字，可點常用原因帶入）。
- **Skeleton**：與真實內容同形狀，光帶掃過；載入少於約 200ms 不顯示，一旦出現至少停留約 400ms 再換成內容，避免一閃而過。看過的列表先顯示上次的資料（記憶體暫存，登出即清），背景更新後替換。
- **Toast**：深藍底白字、上緣金沙條。

## Motion

時長與緩動取自 token（`--duration-*`、`--ease-out`）。`prefers-reduced-motion` 時全部歸零。

GSAP 動畫（`src/lib/motion.ts`）一律在 280ms 內結束，動畫中控制項照常可按。目標用 `data-motion` 屬性標記，不依賴類名。

- 換頁：標題 `data-motion="title"` 像翻牌一樣由上往下翻下來，280ms。
- 列表：`data-motion="item"` 由上往下掛上看板，依序錯開，總長 ≤280ms，最多前 12 筆；查詢結果、篩選或分頁改變時重播。
- 燈號：狀態改變時亮一下（160ms），第一次出現不播。pending 1.6s 慢閃。
- 地圖標記：落下並輕微回彈，280ms。
- Modal 與 Toast 滑入；分頁指示條滑動。
- 電梯轉場只用於之後的室內地圖切換樓層，不用於整站。

## Do's and Don'ts

- Do：金沙只當底色；淺色底線條用 `gold-line`。
- Do：狀態＝燈號＋文字；數字與中文單位分開排。
- Do：確認類動作用 Modal 並列出對象摘要。
- Don't：青綠、薄荷色（回到舊版與「AI 感」）；珊瑚紅（與占用紅燈混淆）。
- Don't：模糊大陰影、漸層底、大圓角、左側色條卡片。
- Don't：外部字型或 CDN（CSP）。
