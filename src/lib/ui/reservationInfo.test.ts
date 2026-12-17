import { describe, expect, it } from "vitest";
import type { Reservation } from "#lib/types.ts";
import {
  isOverdue,
  lampForReservation,
  latestReply,
  modeLabel,
  replies,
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

describe("overdue keys", () => {
  const out = { ...base, status: "checked_out" as const };
  it("is overdue only once a handed-over booking has ended", () => {
    expect(isOverdue(out, at("2026-12-16T12:34:00+08:00"))).toBe(false);
    expect(isOverdue(out, at("2026-12-16T12:35:00+08:00"))).toBe(true);
    expect(isOverdue(base, at("2026-12-17T00:00:00+08:00"))).toBe(false);
  });
  it("lights a red 逾時未還 lamp instead of 使用中", () => {
    const lamp = lampForReservation(out, at("2026-12-16T13:00:00+08:00"));
    expect(lamp.label).toBe("逾時未還");
    expect(lamp.tone).toBe("busy");
    expect(lampForReservation(out, at("2026-12-16T12:10:00+08:00")).label).toBe(
      "使用中",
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
