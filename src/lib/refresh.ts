// Background refresh of the data on screen.
// Never shows bones or errors: a failed round is skipped and tried again.

export const REFRESH_MS = 30_000;
const BUSY_RECHECK_MS = 1_000;

type Doc = {
  hidden: boolean;
  addEventListener(type: "visibilitychange", listener: () => void): void;
  removeEventListener(type: "visibilitychange", listener: () => void): void;
};

/**
 * Calls `run` every `interval` while the page is visible. A round that falls
 * while `paused()` waits and runs once the user is done; coming back to the
 * tab runs at once if a round was missed. Returns the stop function.
 */
export function autoRefresh(
  run: () => unknown,
  {
    interval = REFRESH_MS,
    paused = userBusy,
    doc = typeof document === "undefined" ? undefined : document,
  }: { interval?: number; paused?: () => boolean; doc?: Doc } = {},
): () => void {
  let last = Date.now();
  let owed: ReturnType<typeof setTimeout> | undefined;
  let stopped = false;
  const fire = () => {
    last = Date.now();
    void Promise.resolve()
      .then(run)
      .catch(() => {});
  };
  const tick = () => {
    clearTimeout(owed);
    owed = undefined;
    if (stopped || doc?.hidden) return;
    if (!paused()) return fire();
    // Busy (dialog open, typing): check back shortly instead of waiting a round.
    owed = setTimeout(tick, BUSY_RECHECK_MS);
  };
  const timer = setInterval(tick, interval);
  const onVisible = () => {
    if (!doc?.hidden && Date.now() - last >= interval) tick();
  };
  doc?.addEventListener("visibilitychange", onVisible);
  return () => {
    stopped = true;
    clearInterval(timer);
    clearTimeout(owed);
    doc?.removeEventListener("visibilitychange", onVisible);
  };
}

/** The user is in the middle of something a refresh must not disturb. */
export function userBusy(): boolean {
  if (typeof document === "undefined") return false;
  const focused = document.activeElement;
  if (focused?.matches?.("input, textarea, [contenteditable='true']"))
    return true;
  return !!document.querySelector("dialog[open], [aria-expanded='true']");
}

/** Plain-data equality, enough for API payloads. */
export function same(a: unknown, b: unknown): boolean {
  return JSON.stringify(a) === JSON.stringify(b);
}

export type Diff = { added: number; removed: number; changed: number };

/** How a fresh list differs from the one on screen, matched by id. */
export function diffById<T extends { id: string }>(
  current: T[],
  next: T[],
): Diff {
  const before = new Map(current.map((item) => [item.id, item]));
  const after = new Set(next.map((item) => item.id));
  let added = 0;
  let changed = 0;
  for (const item of next) {
    const old = before.get(item.id);
    if (!old) added++;
    else if (!same(old, item)) changed++;
  }
  const removed = current.filter((item) => !after.has(item.id)).length;
  return { added, removed, changed };
}

/**
 * The rows stay where they are: changes in place may be applied at once.
 * Rows coming or going would move the list, so those wait for the user.
 */
export const staysInPlace = (diff: Diff) => !diff.added && !diff.removed;

export const diffCount = (diff: Diff) =>
  diff.added + diff.removed + diff.changed;

/**
 * Changes on one page of a server-paged list, leaving out rows that only
 * crossed the page edge: a new row on top pushes the last one to the next
 * page (total grew), a row gone pulls the next page's first one up (total
 * shrank). One new request is one update, not two.
 */
export function pageChanges(diff: Diff, before: number, after: number) {
  const pushedOff = Math.min(diff.removed, Math.max(0, after - before));
  const pulledIn = Math.min(diff.added, Math.max(0, before - after));
  return diffCount(diff) - pushedOff - pulledIn;
}

/**
 * A fresh list taken in place: the rows on screen get their new fields at
 * once, while rows coming or going are handed back to wait for the user,
 * so a list that changed shape never holds up the rows that only changed.
 */
export function splitFresh<T extends { id: string }>(current: T[], next: T[]) {
  const fresh = new Map(next.map((item) => [item.id, item]));
  const known = new Set(current.map((item) => item.id));
  return {
    rows: current.map((item) => fresh.get(item.id) ?? item),
    added: next.filter((item) => !known.has(item.id)),
    removed: current.filter((item) => !fresh.has(item.id)),
  };
}
