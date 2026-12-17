// Short building codes, so 系館 can be searched by Chinese name or code.
// Known NTOU codes win; otherwise the commonest room-code prefix is used
// (ENG-201 → ENG).
const KNOWN: Record<string, string> = {
  電資暨綜合教學大樓: "ECG",
  資訊工程學系館: "INS",
};

export function buildingCode(
  name: string,
  roomCodes: string[],
): string | undefined {
  if (KNOWN[name]) return KNOWN[name];
  const counts = new Map<string, number>();
  for (const code of roomCodes) {
    const prefix = /^([A-Za-z]+)[-\s]?\d/.exec(code)?.[1]?.toUpperCase();
    if (prefix) counts.set(prefix, (counts.get(prefix) ?? 0) + 1);
  }
  let best: string | undefined;
  for (const [prefix, count] of counts)
    if (!best || count > counts.get(best)!) best = prefix;
  return best;
}

/** Case-insensitive match on any of the given texts. */
export function matches(query: string, ...texts: (string | undefined)[]) {
  const needle = query.trim().toLowerCase();
  if (!needle) return true;
  return texts.some((text) => text?.toLowerCase().includes(needle));
}
