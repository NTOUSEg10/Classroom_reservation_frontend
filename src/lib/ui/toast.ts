// The one toast of the app, shown by the layout. Success hides itself after
// 5 s; an error stays until closed, so it is not missed.
import { writable } from "svelte/store";

export type ToastTone = "ok" | "error";
export type ToastMessage = { id: number; text: string; tone: ToastTone };

export const toastMessage = writable<ToastMessage | null>(null);

const OK_MS = 5000;
let sequence = 0;
let timer: ReturnType<typeof setTimeout> | undefined;

export function showToast(text: string, tone: ToastTone = "ok"): number {
  const id = ++sequence;
  clearTimeout(timer);
  toastMessage.set({ id, text, tone });
  if (tone === "ok") timer = setTimeout(() => dismissToast(id), OK_MS);
  return id;
}

/** Close the toast; with an id, only if that message is still the one shown. */
export function dismissToast(id?: number) {
  toastMessage.update((current) =>
    id === undefined || current?.id === id ? null : current,
  );
}
