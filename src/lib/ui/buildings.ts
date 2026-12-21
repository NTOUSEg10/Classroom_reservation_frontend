import { refOfRoom } from "#lib/map/campus.ts";

// Short building codes, so 系館 can be searched by Chinese name or code.
// Known NTOU codes win; then the official code most of its rooms start with
// (EE2207 → EE2, not EE); otherwise the commonest letter prefix
// (ENG-201 → ENG).

/** The official building codes, as on the campus map (static/map/campus.json). */
export const OFFICIAL_CODES: readonly string[] = [
  "AAC",
  "ADM",
  "BOH",
  "CE-",
  "CLS",
  "ECG",
  "EE1",
  "EE2",
  "FRB",
  "FSB",
  "FSH",
  "GH1",
  "GH2",
  "GH3",
  "GRC",
  "GYM",
  "HR1",
  "HR2",
  "HRE",
  "INS",
  "IVY",
  "LIB",
  "MAF",
  "MEA",
  "MEB",
  "MFE",
  "MFS",
  "NAV",
  "NVA",
  "OCE",
  "ODB",
  "SAC",
  "SAH",
  "STA",
  "STM",
  "TEC",
  "UAH",
];

const KNOWN: Record<string, string> = {
  電資暨綜合教學大樓: "ECG",
  資訊工程學系館: "INS",
};

export function buildingCode(
  name: string,
  roomCodes: string[],
): string | undefined {
  if (KNOWN[name]) return KNOWN[name];
  const official = commonest(
    roomCodes.map((code) => refOfRoom(code, OFFICIAL_CODES)),
  );
  if (official) return official;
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

function commonest(items: (string | undefined)[]) {
  const counts = new Map<string, number>();
  for (const item of items)
    if (item) counts.set(item, (counts.get(item) ?? 0) + 1);
  let best: string | undefined;
  for (const [item, count] of counts)
    if (!best || count > counts.get(best)!) best = item;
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
