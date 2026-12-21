import { tick } from "svelte";
import { writable } from "svelte/store";
import { showToast } from "./toast";
import { glide, scrolled } from "./paging";

// Our floating tips, in place of the browser's own validation bubbles and
// title tooltips, drawn by FloatingTip in the layout: each floats beside its
// field and never pushes other content around. An error and a hover tip are
// separate layers, so pointing at a button never hides what is wrong.

export type Tone = "error" | "info";
/** What a tip points at: a field or button, or a shape on a map (SVG). */
export type Anchor = HTMLElement | SVGElement;
export type Tip = {
  anchor: Anchor;
  text: string;
  tone: Tone;
  /** Shake once on arrival: "here it is", after a submit. */
  nudge?: boolean;
};

export const tips = {
  error: writable<Tip | null>(null),
  info: writable<Tip | null>(null),
};
const shown: Record<Tone, Tip | null> = { error: null, info: null };
tips.error.subscribe((value) => (shown.error = value));
tips.info.subscribe((value) => (shown.info = value));

export function showTip(
  anchor: Anchor,
  text: string,
  tone: Tone,
  nudge = false,
) {
  tips[tone].set({ anchor, text, tone, nudge });
}
/** Hide the tips, or only those beside `anchor` (of one tone). */
export function hideTip(anchor?: Anchor, only?: Tone) {
  for (const tone of only ? [only] : (["error", "info"] as const)) {
    const current = shown[tone];
    if (current && (!anchor || current.anchor === anchor)) tips[tone].set(null);
  }
}
export const tipOn = (anchor: Anchor, tone?: Tone) =>
  (tone !== "info" && shown.error?.anchor === anchor) ||
  (tone !== "error" && shown.info?.anchor === anchor);

/** What the browser found wrong with a field, as plain flags. */
export type Validity = Partial<
  Record<
    | "valueMissing"
    | "badInput"
    | "rangeUnderflow"
    | "rangeOverflow"
    | "stepMismatch"
    | "tooShort"
    | "tooLong"
    | "patternMismatch"
    | "typeMismatch",
    boolean
  >
>;
export type FieldFacts = {
  validity: Validity;
  /** The field's name as its label shows it, e.g. 借用人數. */
  label: string;
  type?: string;
  min?: string;
  max?: string;
  minLength?: number;
  maxLength?: number;
  /** Unit after a number, e.g. 人 (data-unit). */
  unit?: string;
  /** Own wording for a missing value or a wrong format (data-missing, data-format). */
  missing?: string;
  format?: string;
};

/** A field's first problem in our words, or "" when it is fine. */
export function problemText(field: FieldFacts): string {
  const { validity: v, label, unit = "" } = field;
  const n = (value: string | number | undefined) =>
    unit ? `${value} ${unit}` : String(value);
  if (v.valueMissing)
    return (
      field.missing ??
      (field.type === "file" ? `請選擇${label}` : `請填寫${label}`)
    );
  if (v.badInput) return `${label}請輸入數字`;
  // A field's own format wording covers its length too (e.g. 6–16 碼).
  if (field.format && (v.patternMismatch || v.typeMismatch || v.tooShort))
    return field.format;
  if (v.rangeUnderflow) return `${label}至少 ${n(field.min)}`;
  if (v.rangeOverflow) return `${label}最多 ${n(field.max)}`;
  if (v.stepMismatch) return `${label}請輸入整數`;
  if (v.tooShort) return `${label}至少 ${field.minLength} 字`;
  if (v.tooLong) return `${label}最多 ${field.maxLength} 字`;
  if (v.patternMismatch || v.typeMismatch)
    return (
      field.format ??
      (field.type === "email" ? "請輸入正確的 email" : `${label}格式不符`)
    );
  return "";
}

/** Problems that can only grow by typing more: shown while typing. */
export const worsensWithTyping = (v: Validity) =>
  !!(v.rangeOverflow || v.tooLong || v.badInput);

type Checked = HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement;

function checkable(node: EventTarget | null): node is Checked {
  if (!(
    node instanceof HTMLInputElement ||
    node instanceof HTMLTextAreaElement ||
    node instanceof HTMLSelectElement
  ))
    return false;
  return !node.disabled && node.type !== "hidden" && node.willValidate;
}

function labelOf(field: Checked) {
  const caption = field
    .closest(".field")
    ?.querySelector(".field-label")?.textContent;
  return (caption || field.getAttribute("aria-label") || "此欄").trim();
}

/** The field's problem now, "" if none. Blank text counts as missing. */
export function problemOf(field: Checked): string {
  const blank =
    field.required &&
    !(field instanceof HTMLSelectElement) &&
    field.type !== "file" &&
    field.value.trim() === "";
  const validity: Validity = blank
    ? { valueMissing: true }
    : (field.validity as unknown as Validity);
  return problemText({
    validity,
    label: labelOf(field),
    type: field.type,
    min: "min" in field ? field.min : undefined,
    max: "max" in field ? field.max : undefined,
    minLength: "minLength" in field ? field.minLength : undefined,
    maxLength: "maxLength" in field ? field.maxLength : undefined,
    unit: field.dataset.unit,
    missing: field.dataset.missing,
    format: field.dataset.format,
  });
}

function mark(field: HTMLElement, text: string) {
  if (text) field.setAttribute("aria-invalid", "true");
  else field.removeAttribute("aria-invalid");
}

/**
 * Bring a field into view (clear of the sticky header), put the cursor in
 * it and float the problem beside it.
 */
export async function pointTo(field: HTMLElement, text: string) {
  const box = field.getBoundingClientRect();
  const covered =
    parseFloat(getComputedStyle(document.documentElement).scrollPaddingTop) ||
    0;
  // Under the sticky header, or too low to leave room for the tip below it.
  const hidden = box.top < covered || box.bottom > innerHeight - 80;
  if (hidden) {
    field.scrollIntoView({ block: "center", behavior: glide() });
    await scrolled();
  }
  field.focus({ preventScroll: true });
  showTip(field, text, "error", true);
}

/**
 * A problem that is no single field's (the server said no, the network
 * failed): floated on the button that sent it, e.g. the form's submit or a
 * dialog's confirm. A toast if that button is gone.
 */
export async function pointToButton(selector: string, text: string) {
  await tick();
  const button = document.querySelector<HTMLElement>(selector);
  if (button && button.getClientRects().length) await pointTo(button, text);
  else showToast(text, "error");
}

/** A problem a page finds itself (one not on a form field's attributes). */
export type Problem = { field: HTMLElement; text: string };

const before = (a: Problem, b: Problem) =>
  a.field.compareDocumentPosition(b.field) & Node.DOCUMENT_POSITION_FOLLOWING
    ? -1
    : 1;

/**
 * Our checks on a form, in place of the browser's: on submit, the first
 * field with a problem (in page order, with the page's own `extra` ones) is
 * pointed to and the submit stops. A field turns red once left with a
 * problem or after a submit, and its tip floats while the cursor is in it.
 */
export function checks(
  form: HTMLFormElement,
  options: { extra?: () => Problem[] } = {},
) {
  form.noValidate = true;
  const fields = () => [...form.elements].filter(checkable);

  function submit(event: SubmitEvent) {
    const found: Problem[] = options.extra?.() ?? [];
    for (const field of fields()) {
      const text = problemOf(field);
      mark(field, text);
      if (text) found.push({ field, text });
    }
    if (!found.length) return;
    event.preventDefault();
    event.stopImmediatePropagation();
    found.sort(before);
    void pointTo(found[0].field, found[0].text);
  }
  function focusin(event: FocusEvent) {
    const field = event.target;
    if (!checkable(field) || !field.hasAttribute("aria-invalid")) return;
    const text = problemOf(field);
    if (text) showTip(field, text, "error");
  }
  function focusout(event: FocusEvent) {
    const field = event.target;
    if (!checkable(field)) return;
    hideTip(field);
    // Empty is fine until a submit; a wrong value is marked on leaving.
    const text = field.value.trim() ? problemOf(field) : "";
    if (text || field.hasAttribute("aria-invalid"))
      mark(field, problemOf(field));
  }
  function input(event: Event) {
    const field = event.target;
    if (!checkable(field)) return;
    const text = problemOf(field);
    const marked = field.hasAttribute("aria-invalid");
    if (!text) {
      mark(field, "");
      hideTip(field);
    } else if (marked || worsensWithTyping(field.validity as never)) {
      mark(field, text);
      showTip(field, text, "error");
    }
  }

  form.addEventListener("submit", submit, true);
  form.addEventListener("focusin", focusin);
  form.addEventListener("focusout", focusout);
  form.addEventListener("input", input);
  return {
    update(next: { extra?: () => Problem[] } = {}) {
      options = next;
    },
    destroy() {
      form.removeEventListener("submit", submit, true);
      form.removeEventListener("focusin", focusin);
      form.removeEventListener("focusout", focusout);
      form.removeEventListener("input", input);
      for (const field of fields()) hideTip(field);
    },
  };
}

// Elements with a tooltip of their own: the page-wide clipped-text tip
// (clipTip) leaves them and everything inside them alone.
const owners = new WeakSet<Element>();
export const ownsTip = (node: Element) => owners.has(node);

/**
 * Our hover/focus tip in place of a title attribute. Mouse hover waits a
 * moment like a title does; keyboard focus shows it at once.
 */
export function tooltip(
  node: HTMLElement,
  text: string | undefined,
  shouldShow = () => true,
) {
  let current = text;
  let timer: ReturnType<typeof setTimeout> | undefined;
  const own = () => (current ? owners.add(node) : owners.delete(node));
  own();
  const show = () => {
    if (current && shouldShow()) showTip(node, current, "info");
    else hideTip(node, "info");
  };
  const enter = (event: PointerEvent) => {
    if (event.pointerType !== "mouse") return;
    clearTimeout(timer);
    timer = setTimeout(show, 350);
  };
  const leave = () => {
    clearTimeout(timer);
    hideTip(node, "info");
  };
  const focus = () => {
    if (node.matches(":focus-visible")) show();
  };
  const key = (event: KeyboardEvent) => {
    if (event.key === "Escape") hideTip(node, "info");
  };
  node.addEventListener("pointerenter", enter);
  node.addEventListener("pointerleave", leave);
  node.addEventListener("focus", focus);
  node.addEventListener("blur", leave);
  node.addEventListener("pointerdown", leave);
  node.addEventListener("keydown", key);
  return {
    update(next: string | undefined) {
      current = next;
      own();
      if (tipOn(node, "info")) show();
    },
    destroy() {
      clearTimeout(timer);
      hideTip(node, "info");
      owners.delete(node);
      node.removeEventListener("pointerenter", enter);
      node.removeEventListener("pointerleave", leave);
      node.removeEventListener("focus", focus);
      node.removeEventListener("blur", leave);
      node.removeEventListener("pointerdown", leave);
      node.removeEventListener("keydown", key);
    },
  };
}

export function tooltipIfClipped(node: HTMLElement, text: string | undefined) {
  return tooltip(node, text, () => node.scrollWidth > node.clientWidth);
}
