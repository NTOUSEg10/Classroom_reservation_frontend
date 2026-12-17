import type { Reservation } from "#lib/types.ts";
import { formatDateTime } from "#lib/time.ts";
import { lampForStatus, type Lamp } from "./lamps";

// What a reservation's detail shows, shared by 我的借用 and 借用管理.

export const modeLabel = (mode: string) =>
  mode === "immediate" ? "即時借用" : "預約借用";

/** Key handed over and the booking has ended: 逾時未還. */
export const isOverdue = (record: Reservation, now = Date.now()) =>
  record.status === "checked_out" && Date.parse(record.ends_at) <= now;

const OVERDUE: Lamp = {
  tone: "busy",
  label: "逾時未還",
  detail: "已交付鑰匙",
  pulse: true,
};

export const lampForReservation = (
  record: Reservation,
  now = Date.now(),
): Lamp => (isOverdue(record, now) ? OVERDUE : lampForStatus(record.status));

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
