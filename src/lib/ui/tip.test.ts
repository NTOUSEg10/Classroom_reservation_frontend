import { describe, expect, it } from "vitest";
import { get } from "svelte/store";
import { problemText, tips, tooltipIfClipped, worsensWithTyping } from "./tip";

const field = (validity: object, extra: object = {}) =>
  problemText({ validity, label: "借用人數", ...extra });

describe("problemText", () => {
  it("is empty when nothing is wrong", () => {
    expect(field({})).toBe("");
  });
  it("asks for a missing value by the field's name", () => {
    expect(field({ valueMissing: true })).toBe("請填寫借用人數");
    expect(
      field({ valueMissing: true }, { type: "file", label: "教室圖資" }),
    ).toBe("請選擇教室圖資");
    expect(field({ valueMissing: true }, { missing: "請選擇開始時間" })).toBe(
      "請選擇開始時間",
    );
  });
  it("names the limit with its unit", () => {
    expect(field({ rangeOverflow: true }, { max: "48", unit: "人" })).toBe(
      "借用人數最多 48 人",
    );
    expect(field({ rangeUnderflow: true }, { min: "1", unit: "人" })).toBe(
      "借用人數至少 1 人",
    );
    expect(
      field({ tooLong: true }, { label: "借用事由", maxLength: 500 }),
    ).toBe("借用事由最多 500 字");
  });
  it("uses the field's own format wording, length included", () => {
    const format = "校園證號請輸入 6–16 位英文或數字";
    expect(field({ patternMismatch: true }, { format })).toBe(format);
    expect(field({ tooShort: true }, { format, minLength: 6 })).toBe(format);
    expect(field({ typeMismatch: true }, { type: "email" })).toBe(
      "請輸入正確的 email",
    );
  });
});

describe("worsensWithTyping", () => {
  it("is true only for problems more typing cannot fix", () => {
    expect(worsensWithTyping({ rangeOverflow: true })).toBe(true);
    expect(worsensWithTyping({ tooShort: true })).toBe(false);
    expect(worsensWithTyping({ valueMissing: true })).toBe(false);
  });
});

describe("tooltipIfClipped", () => {
  it("shows the full value only when the cell has hidden text", () => {
    const cell = Object.assign(new EventTarget(), {
      clientWidth: 100,
      scrollWidth: 100,
      matches: () => true,
    });
    const action = tooltipIfClipped(cell as unknown as HTMLElement, "圖書館");
    try {
      cell.dispatchEvent(new Event("focus"));
      expect(get(tips.info)).toBeNull();

      cell.scrollWidth = 120;
      cell.dispatchEvent(new Event("focus"));
      expect(get(tips.info)?.text).toBe("圖書館");
    } finally {
      action.destroy();
    }
  });
});
