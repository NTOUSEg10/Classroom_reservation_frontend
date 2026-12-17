import { describe, expect, it } from "vitest";
import type { Reservation } from "#lib/types.ts";
import {
  handOverBlock,
  isAwaitingReturn,
  isOverdue,
  lampForReservation,
  latestReply,
  modeLabel,
  replies,
  setReturnGrace,
} from "./reservationInfo";

const base: Reservation = {
  id: "r",
  user_id: "u",
  room_id: "room",
  starts_at: "2026-12-16T12:05:00+08:00",
  ends_at: "2026-12-16T12:35:00+08:00",
  purpose: "考試",
  attendees: 30,
  mode: "scheduled",
  status: "approved",
  created_at: "2026-12-15T09:00:00+08:00",
};
const at = (iso: string) => Date.parse(iso);

describe("keys out after the booking", () => {
  const out = { ...base, status: "checked_out" as const };
  // Ends 12:35; the key may come back until 13:05 (30-minute grace).
  it("is overdue only once the grace after the booking is over", () => {
    expect(isOverdue(out, at("2026-12-16T12:35:00+08:00"))).toBe(false);
    expect(isOverdue(out, at("2026-12-16T13:04:00+08:00"))).toBe(false);
    expect(isOverdue(out, at("2026-12-16T13:05:00+08:00"))).toBe(true);
    expect(isOverdue(base, at("2026-12-17T00:00:00+08:00"))).toBe(false);
  });
  it("awaits the return between the end and the grace", () => {
    expect(isAwaitingReturn(out, at("2026-12-16T12:34:00+08:00"))).toBe(false);
    expect(isAwaitingReturn(out, at("2026-12-16T12:35:00+08:00"))).toBe(true);
    expect(isAwaitingReturn(out, at("2026-12-16T13:05:00+08:00"))).toBe(false);
  });
  it("lights 使用中, then orange 待歸還, then red 逾時未還", () => {
    const lamp = (iso: string) => lampForReservation(out, at(iso));
    expect(lamp("2026-12-16T12:10:00+08:00").label).toBe("使用中");
    expect(lamp("2026-12-16T12:40:00+08:00")).toMatchObject({
      label: "待歸還",
      tone: "wait",
    });
    expect(lamp("2026-12-16T13:10:00+08:00")).toMatchObject({
      label: "逾時未還",
      tone: "busy",
    });
    const back = { ...base, status: "completed" as const };
    expect(
      lampForReservation(back, at("2026-12-16T14:00:00+08:00")).label,
    ).toBe("已歸還");
  });
  it("follows the server's grace", () => {
    setReturnGrace(10);
    try {
      expect(isOverdue(out, at("2026-12-16T12:45:00+08:00"))).toBe(true);
    } finally {
      setReturnGrace(30);
    }
  });
});

describe("handing the key over", () => {
  // Booking 12:05–12:35: the key may go out from 11:50 until 12:35.
  it("opens 15 minutes before the start and closes at the end", () => {
    expect(handOverBlock(base, at("2026-12-16T11:49:00+08:00"))).toBe(
      "11:50 起可交付（開始前 15 分鐘）",
    );
    expect(
      handOverBlock(base, at("2026-12-16T11:50:00+08:00")),
    ).toBeUndefined();
    expect(
      handOverBlock(base, at("2026-12-16T12:34:00+08:00")),
    ).toBeUndefined();
    expect(handOverBlock(base, at("2026-12-16T12:35:00+08:00"))).toBe(
      "借用已結束，無法交付",
    );
  });
});

describe("replies", () => {
  it("names the note by outcome and lists keys after it", () => {
    const record = {
      ...base,
      status: "completed" as const,
      decision_reason: "請準時歸還",
      key_handed_at: "2026-12-16T12:00:00+08:00",
      key_returned_at: "2026-12-16T12:40:00+08:00",
    };
    expect(replies(record).map((reply) => reply.label)).toEqual([
      "審核說明",
      "交付鑰匙",
      "歸還鑰匙",
    ]);
    expect(latestReply(record)).toMatch(/^歸還鑰匙：.*12:40/);
    expect(
      replies({ ...base, status: "rejected", decision_reason: "時段衝突" })[0],
    ).toEqual({ label: "拒絕原因", text: "時段衝突" });
  });
  it("is empty without any reply", () => {
    expect(latestReply(base)).toBe("");
  });
  it("labels the mode", () => {
    expect(modeLabel("immediate")).toBe("即時借用");
    expect(modeLabel("scheduled")).toBe("預約借用");
  });
});
