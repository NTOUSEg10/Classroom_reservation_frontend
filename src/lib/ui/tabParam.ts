// Keeps a page's open tab in the address (?tab=…), so a reload or a
// shared link lands on the same tab. The default tab leaves no trace.
export const TAB_PARAM = "tab";

export function tabFrom<T extends string>(
  url: URL,
  ids: readonly T[],
  fallback: T,
): T {
  const value = url.searchParams.get(TAB_PARAM);
  return ids.find((id) => id === value) ?? fallback;
}

export function tabHref(url: URL, id: string, fallback: string): string {
  const next = new URL(url);
  if (id === fallback) next.searchParams.delete(TAB_PARAM);
  else next.searchParams.set(TAB_PARAM, id);
  return next.pathname + next.search + next.hash;
}
