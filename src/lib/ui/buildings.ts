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

type Placed = { building: string; code: string };

/**
 * 系館 menus: the Chinese name, with its code beside it and searchable.
 * `names` adds buildings known without their rooms (their code, if any,
 * comes from the known codes).
 */
export function buildingOptions(rooms: Placed[], names: string[] = []) {
  const codes = new Map<string, string[]>();
  for (const name of names) if (name) codes.set(name, []);
  for (const room of rooms) {
    if (!room.building) continue;
    codes.set(room.building, [...(codes.get(room.building) ?? []), room.code]);
  }
  return [...codes]
    .sort((a, b) => a[0].localeCompare(b[0], "zh-Hant"))
    .map(([name, roomCodes]) => {
      const code = buildingCode(name, roomCodes);
      return { value: name, label: name, hint: code, keywords: code };
    });
}

/** A room's code from its building's code and its number: ECG + 109. */
export function roomCodeFor(prefix: string | undefined, number: string) {
  const bare = number.replace(/\s+/g, "").toUpperCase();
  if (!bare || !prefix || bare.startsWith(prefix.toUpperCase())) return bare;
  return prefix.toUpperCase() + bare;
}

/** The floor a room number reads as: 109 → 1, 1203 → 12, B01 → -1. */
export function floorFromNumber(number: string): number | undefined {
  const bare = number.trim().toUpperCase();
  const basement = /^B(\d)/.exec(bare);
  // B01 is room 01 on B1F; B203, room 03 on B2F.
  if (basement) return -(Number(basement[1]) || 1);
  const digits = /^(\d+)\d{2}[A-Z]?$/.exec(bare);
  const floor = digits ? Number(digits[1]) : 0;
  return floor >= 1 && floor <= 100 ? floor : undefined;
}
