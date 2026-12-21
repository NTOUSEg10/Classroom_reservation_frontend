import { describe, expect, it } from "vitest";
import {
  LISTED_CODES,
  courseSyncReport,
  type CourseSyncResult,
} from "./courseSyncReport";

const result = (changes: Partial<CourseSyncResult> = {}): CourseSyncResult => ({
  term: "1152",
  slots: 4,
  added: 2,
  removed: 2,
  unchanged: 2,
  unmatched_rooms: 0,
  unmatched_codes: [],
  skipped: 0,
  conflicts: 0,
  ...changes,
});

describe("courseSyncReport", () => {
  it("tells what the sync changed", () => {
    expect(courseSyncReport(result())).toBe(
      "115 學年　2 學期已同步 4 筆節次：新增 2 筆、移除 2 筆、不變 2 筆。",
    );
  });

  it("says so when a resync changed nothing", () => {
    expect(
      courseSyncReport(result({ added: 0, removed: 0, unchanged: 4 })),
    ).toContain("與上次同步相同，沒有異動。");
  });

  it("names the codes no room carries", () => {
    const report = courseSyncReport(
      result({
        unmatched_rooms: 2,
        unmatched_codes: [
          { code: "ZZZ999", slots: 2 },
          { code: "YYY888", slots: 1 },
        ],
      }),
    );
    expect(report).toContain("課表上有 2 個教室代碼不在教室清單裡");
    expect(report).toContain("ZZZ999（2 節）、YYY888（1 節）。");
  });

  it("counts the codes past the listed ones", () => {
    const codes = Array.from({ length: LISTED_CODES + 3 }, (_, index) => ({
      code: `C${index}`,
      slots: 1,
    }));
    const report = courseSyncReport(
      result({ unmatched_rooms: codes.length, unmatched_codes: codes }),
    );
    expect(report).toContain(`C${LISTED_CODES - 1}（1 節），另有 3 個。`);
    expect(report).not.toContain(`C${LISTED_CODES}（`);
  });
});
