import type { Reservation } from "#lib/types.ts";
import { formatDateTime, formatTime } from "#lib/time.ts";
import { lampForStatus, type Lamp } from "./lamps";

// What a reservation's detail shows, shared by 我的借用 and 借用管理.

export const modeLabel = (mode: string) =>
  mode === "immediate" ? "即時借用" : "預約借用";

// How long after a booking ends its key may still come back before it is
// 逾時未還: the server's RETURN_GRACE_PERIOD, read from /api/config.
let graceMs = 30 * 60_000;
export function setReturnGrace(minutes: number | undefined) {
  if (typeof minutes === "number" && minutes >= 0) graceMs = minutes * 60_000;
}

const keyOut = (record: Reservation) =>
  record.status === "checked_out" && !record.key_returned_at;

/** Booking ended, key not back, grace not over yet: 待歸還. */
export const isAwaitingReturn = (record: Reservation, now = Date.now()) => {
  const end = Date.parse(record.ends_at);
  return keyOut(record) && end <= now && now < end + graceMs;
};

/** Key still out once the grace after the booking is over: 逾時未還. */
export const isOverdue = (record: Reservation, now = Date.now()) =>
  keyOut(record) && Date.parse(record.ends_at) + graceMs <= now;

const AWAITING: Lamp = {
  tone: "wait",
  label: "待歸還",
  detail: "借用已結束",
  pulse: true,
};
const OVERDUE: Lamp = {
  tone: "busy",
  label: "逾時未還",
  detail: "已交付鑰匙",
  pulse: true,
};

/** Lamp by status, and for a key out by time too (the status stays). */
export const lampForReservation = (
  record: Reservation,
  now = Date.now(),
): Lamp =>
  isOverdue(record, now)
    ? OVERDUE
    : isAwaitingReturn(record, now)
      ? AWAITING
      : lampForStatus(record.status);

// The server hands a key over from 15 minutes before the start until the
// booking ends.
const HAND_OVER_EARLY = 15 * 60_000;
/** Why the key cannot be handed over at `now`, or undefined if it can. */
export function handOverBlock(record: Reservation, now = Date.now()) {
  if (Date.parse(record.ends_at) <= now) return "借用已結束，無法交付";
  const from = Date.parse(record.starts_at) - HAND_OVER_EARLY;
  if (now < from)
    return `${formatTime(new Date(from).toISOString())} 起可交付（開始前 15 分鐘）`;
  return undefined;
}

export type Reply = { label: string; text?: string; at?: string };

/** The admin's replies in order: the decision note, then the keys. */
export function replies(record: Reservation): Reply[] {
  const list: Reply[] = [];
  if (record.decision_reason)
    list.push({
      label:
        record.status === "rejected"
          ? "拒絕原因"
          : record.status === "cancelled"
            ? "取消原因"
            : "審核說明",
      text: record.decision_reason,
    });
  if (record.key_handed_at)
    list.push({ label: "交付鑰匙", at: record.key_handed_at });
  if (record.key_returned_at)
    list.push({ label: "歸還鑰匙", at: record.key_returned_at });
  return list;
}

export const replyText = (reply: Reply) =>
  `${reply.label}：${reply.text ?? formatDateTime(reply.at!)}`;

/** The newest reply as one line, or "" when there is none. */
export function latestReply(record: Reservation): string {
  const list = replies(record);
  return list.length ? replyText(list[list.length - 1]) : "";
}
