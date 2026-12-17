import { describe, expect, it } from "vitest";
import type { Status } from "#lib/types.ts";
import { lampForRoom, lampForStatus, lampText } from "./lamps";

describe("status lamps", () => {
  it("maps every reservation status to a lamp with text", () => {
    const statuses: Status[] = [
      "pending",
      "approved",
      "rejected",
      "checked_out",
      "completed",
      "cancelled",
    ];
    for (const status of statuses) {
      const lamp = lampForStatus(status);
      expect(lamp.label.length).toBeGreaterThan(0);
    }
    expect(lampForStatus("pending")).toEqual({
      tone: "wait",
      label: "審核中",
      pulse: true,
    });
    expect(lampForStatus("checked_out").tone).toBe("use");
    expect(lampForStatus("rejected").tone).toBe("busy");
  });

  it("only pending pulses", () => {
    expect(lampForStatus("approved").pulse).toBe(false);
    expect(lampForStatus("pending").pulse).toBe(true);
  });

  it("describes room availability", () => {
    expect(lampForRoom({ active: false }).tone).toBe("off");
    expect(lampForRoom({ active: true, available: false }).tone).toBe("busy");
    expect(lampForRoom({ active: true, available: true }).tone).toBe("ok");
    expect(lampForRoom({ active: true }).tone).toBe("ok");
  });
});

describe("lampText", () => {
  it("joins label and detail for messages", () => {
    expect(lampText(lampForStatus("checked_out"))).toBe("使用中・已交付鑰匙");
    expect(lampText(lampForStatus("approved"))).toBe("已核准");
  });
});
