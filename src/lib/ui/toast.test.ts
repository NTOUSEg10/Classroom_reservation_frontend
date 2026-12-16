import { get } from "svelte/store";
import { afterEach, describe, expect, it, vi } from "vitest";
import { dismissToast, showToast, toastMessage } from "./toast";

afterEach(() => {
  dismissToast();
  vi.useRealTimers();
});

describe("toast", () => {
  it("shows one message at a time, newest wins", () => {
    showToast("第一則");
    showToast("第二則", "error");
    expect(get(toastMessage)).toMatchObject({ text: "第二則", tone: "error" });
  });
  it("hides a success message by itself", () => {
    vi.useFakeTimers();
    showToast("已儲存");
    vi.advanceTimersByTime(4999);
    expect(get(toastMessage)?.text).toBe("已儲存");
    vi.advanceTimersByTime(1);
    expect(get(toastMessage)).toBeNull();
  });
  it("keeps an error until it is closed", () => {
    vi.useFakeTimers();
    showToast("取消失敗", "error");
    vi.advanceTimersByTime(60_000);
    expect(get(toastMessage)?.text).toBe("取消失敗");
    dismissToast();
    expect(get(toastMessage)).toBeNull();
  });
  it("a stale timer does not close a newer message", () => {
    vi.useFakeTimers();
    showToast("舊的");
    vi.advanceTimersByTime(3000);
    showToast("新的", "error");
    vi.advanceTimersByTime(5000);
    expect(get(toastMessage)?.text).toBe("新的");
  });
  it("dismissing by id leaves a newer message alone", () => {
    const first = showToast("舊的", "error");
    showToast("新的", "error");
    dismissToast(first);
    expect(get(toastMessage)?.text).toBe("新的");
  });
});
