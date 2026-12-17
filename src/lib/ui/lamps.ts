import type { Status } from "#lib/types.ts";

export type LampTone = "ok" | "busy" | "wait" | "use" | "off";
/** label: the state in a few characters; detail: a second, smaller line. */
export type Lamp = {
  tone: LampTone;
  label: string;
  pulse: boolean;
  detail?: string;
};

const reservationLamps: Record<Status, Lamp> = {
  pending: { tone: "wait", label: "審核中", pulse: true },
  approved: { tone: "ok", label: "已核准", pulse: false },
  checked_out: {
    tone: "use",
    label: "使用中",
    detail: "已交付鑰匙",
    pulse: false,
  },
  completed: { tone: "off", label: "已歸還", pulse: false },
  rejected: { tone: "busy", label: "已拒絕", pulse: false },
  cancelled: { tone: "off", label: "已取消", pulse: false },
};

export const lampForStatus = (status: Status): Lamp => reservationLamps[status];

/** Label and detail as one phrase, for messages. */
export const lampText = (lamp: Lamp) =>
  lamp.detail ? `${lamp.label}・${lamp.detail}` : lamp.label;

/** Lamp for a room against the searched time window. */
export const lampForRoom = (room: {
  active: boolean;
  available?: boolean;
}): Lamp => {
  if (!room.active) return { tone: "off", label: "停用", pulse: false };
  if (room.available === false)
    return { tone: "busy", label: "此時段已占用", pulse: false };
  return { tone: "ok", label: "此時段可借", pulse: false };
};
