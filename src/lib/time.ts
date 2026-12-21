export const dateInput = (date = new Date()) =>
  new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Taipei",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(date);
export const taipeiISO = (date: string, time: string) =>
  `${date}T${time}:00+08:00`;
export const formatDateTime = (value: string) =>
  new Intl.DateTimeFormat("zh-TW", {
    timeZone: "Asia/Taipei",
    month: "2-digit",
    day: "2-digit",
    weekday: "short",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  }).format(new Date(value));
export const formatTime = (value: string) =>
  new Intl.DateTimeFormat("zh-TW", {
    timeZone: "Asia/Taipei",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  }).format(new Date(value));
export function validateSlot(
  date: string,
  start: string,
  end: string,
  now = new Date(),
  reservation = false,
) {
  if (
    !/^\d{4}-\d{2}-\d{2}$/.test(date) ||
    !/^\d{2}:\d{2}$/.test(start) ||
    !/^\d{2}:\d{2}$/.test(end)
  )
    return "請填寫完整日期與起迄時間。";
  const begins = new Date(taipeiISO(date, start));
  const finishes = new Date(taipeiISO(date, end));
  const minutes = (finishes.getTime() - begins.getTime()) / 60_000;
  if (Number.isFinite(begins.getTime()) && dateInput(begins) !== date)
    return "請填寫有效日期。";
  if (!Number.isFinite(minutes) || minutes <= 0)
    return "結束時間必須晚於開始時間。";
  if (start < "08:00" || end > "22:00") return "教室開放時間為 08:00–22:00。";
  if (reservation && (minutes < 30 || minutes > 480))
    return "每次借用需介於 30 分鐘至 8 小時。";
  if (reservation && begins.getTime() < now.getTime() - 300_000)
    return "開始時間已過，請重新選擇時段。";
  if (reservation && begins.getTime() > now.getTime() + 90 * 86_400_000)
    return "最多可預約未來 90 天的教室。";
  return "";
}
export function weekDates(date: string) {
  const anchor = new Date(`${date}T12:00:00+08:00`);
  const weekday = (anchor.getUTCDay() + 6) % 7;
  return Array.from({ length: 7 }, (_, index) =>
    dateInput(new Date(anchor.getTime() + (index - weekday) * 86_400_000)),
  );
}
export function addDays(date: string, days: number) {
  return dateInput(
    new Date(new Date(`${date}T12:00:00+08:00`).getTime() + days * 86_400_000),
  );
}
/** The same day `months` on, or the month's last day if it has no such day. */
export function addMonths(date: string, months: number) {
  const [year, month, day] = date.split("-").map(Number);
  const index = year * 12 + month - 1 + months;
  const target = { year: Math.floor(index / 12), month: (index % 12) + 1 };
  const last = new Date(Date.UTC(target.year, target.month, 0)).getUTCDate();
  return `${String(target.year).padStart(4, "0")}-${String(target.month).padStart(2, "0")}-${String(Math.min(day, last)).padStart(2, "0")}`;
}

const OPEN = 8 * 60;
const CLOSE = 22 * 60;
const STEP = 5;
const MIN_LENGTH = 30;
const DEFAULT_LENGTH = 120;
const clockOf = (minutes: number) =>
  `${String(Math.floor(minutes / 60)).padStart(2, "0")}:${String(minutes % 60).padStart(2, "0")}`;

/**
 * Search window offered before the user picks a time: two hours from the
 * next 5-minute mark today, clipped to 22:00; once less than 30 minutes are
 * left today (after 21:30), tomorrow from opening.
 */
/** No 30-minute slot can still start today (the same 21:30 cut as above). */
export function todayClosed(now = new Date()) {
  return defaultWindow(now).date !== dateInput(now);
}

export function defaultWindow(now = new Date()) {
  const today = dateInput(now);
  const minutes =
    (now.getTime() - new Date(taipeiISO(today, "00:00")).getTime()) / 60_000;
  const start = Math.max(OPEN, Math.ceil(minutes / STEP) * STEP);
  if (start > CLOSE - MIN_LENGTH)
    return {
      date: addDays(today, 1),
      start: clockOf(OPEN),
      end: clockOf(OPEN + DEFAULT_LENGTH),
    };
  return {
    date: today,
    start: clockOf(start),
    end: clockOf(Math.min(start + DEFAULT_LENGTH, CLOSE)),
  };
}
