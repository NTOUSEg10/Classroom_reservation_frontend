// Keeps a page's open tab in the address (?tab=…), so a reload or a
// shared link lands on the same tab. The default tab leaves no trace.
export const TAB_PARAM = "tab";
// SvelteKit's page.url is read-only: only reading it is needed here.
type PageUrl = Pick<URL, "href"> & {
  searchParams: { get(name: string): string | null };
};

export function tabFrom<T extends string>(
  url: PageUrl,
  ids: readonly T[],
  fallback: T,
): T {
  const value = url.searchParams.get(TAB_PARAM);
  return ids.find((id) => id === value) ?? fallback;
}

export function tabHref(url: PageUrl, id: string, fallback: string): string {
  const next = new URL(url.href);
  if (id === fallback) next.searchParams.delete(TAB_PARAM);
  else next.searchParams.set(TAB_PARAM, id);
  return next.pathname + next.search + next.hash;
}
