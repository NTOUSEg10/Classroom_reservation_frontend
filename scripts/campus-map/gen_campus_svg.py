"""Generate a styled campus SVG for NTOU (Keelung) from an Overpass JSON dump.

Usage: python3 gen_campus_svg.py all.json out.svg
Data © OpenStreetMap contributors (ODbL).
"""

import json
import math
import sys
from html import escape

CAMPUS_REL = 5473923
HIGHLIGHT_REFS = {"ECG", "INS", "EE2"}  # buildings with floor plans
# OSM ways that hold several official buildings. Cut across the polygon's longest edge;
# "cuts" are fractions along that axis (west->east), "parts" the codes in the same order.
SPLIT = {
    # INS (west, left when facing the sea) + EE2 (east); user says the seam is about midway.
    367832849: {"cuts": [0.5], "parts": ["INS", "EE2"]},
    # 工學一館: three north wings on one spine. Official map #61, #60, #58 run west->east.
    # Cuts sit at the two notches between wings. Wing order is a best guess; verify on site.
    367832850: {"cuts": [0.526, 0.806], "parts": ["CE-", "NVA", "HR1"]},
}
# Official NTOU building codes (校方建築代碼表). Names below override OSM names.
OFFICIAL = {
    "AAC": "水生動物實驗中心", "BOH": "人文大樓", "CC3": "電算中心(圖資處)三樓", "CE-": "工學院大樓",
    "CLS": "生命科學院館", "EE1": "電機一館", "EE2": "電機二館", "FRB": "第一餐廳",
    "FSH": "環漁系館", "GH1": "綜合一館", "GH2": "綜合二館", "GH3": "綜合三館",
    "GRC": "綜合研究中心", "GYM": "體育館", "HR1": "河工一館", "HR2": "河工二館",
    "HRE": "海工館", "INS": "資工系館", "IVY": "沛華大樓", "LIB": "圖書館大樓",
    "MAF": "海事大樓", "MEA": "機械A館", "MEB": "機械B館", "MFE": "食科工程館",
    "MFS": "食品科學館", "NAV": "商船大樓", "NVA": "造船系館", "OCE": "海洋系館",
    "SAH": "海空大樓", "SPF": "體育場地", "STA": "育樂館", "STM": "航管大樓",
    "TEC": "技術大樓", "UAH": "空蝕水槽", "SAC": "學生活動中心", "ADM": "行政大樓",
    "ODB": "海大意象館(海洋夢想基地)", "FSB": "食安所館", "ECG": "電資暨綜合教學大樓",
    "MZ-": "馬祖校區教學大樓",
}
# OSM way id -> official code, where OSM's ref is missing or differs.
RECODE = {
    367681572: "SAH",   # OSM: 海空大樓 MAT
    367832843: "CLS",   # OSM: CLSA
    1484287274: "GH2",  # OSM: 綜合2管 GB2
    367681578: "FRB",   # OSM: 第一餐廳FRB, no ref
    367832853: "UAH",   # OSM: 大型空蝕水槽實驗室, no ref
    367832851: "HRE",   # OSM: 海洋工程綜合試驗館 = 官方圖 #56 海洋工程綜合實驗館
    367832840: "OCE",   # OSM: 海洋環境資訊系系館 = 官方圖 #46 海洋系館
    1495028535: "FSB",
    1341470944: "ODB",  # OSM: unnamed, across 北寧路 from 濱海校門; 官方圖 #26 -- TENTATIVE  # OSM: unnamed 2F, position matches 官方圖 #47 食安所館
}
RENAME = {i: {"ref": r, "name": OFFICIAL[r]} for i, r in RECODE.items()}
PAD_M = 40
EXTRA_CAMPUS = {367832851, 1488866463, 1488866464, 1495010199, 1520837769, 1519743828, 1519743831}
SCALE = 1.0  # px per metre

SAND, SAND_DEEP, NAVY, GOLD = "#F3EEE4", "#E6DDCB", "#1F3460", "#D9A441"
SEA, ROAD, GREEN = "#CFE0E3", "#FFFFFF", "#D8E2CC"

src, out = sys.argv[1], sys.argv[2]
elements = json.load(open(src))["elements"]
# Buildings OSM lacks, traced from NLSC 2024 orthophoto (PHOTO2, z19). Approximate.
TRACED = [
    {"id": -1, "ref": "LIB", "geometry": [  # 圖書館大樓, pyramid skylight roof south of GRC
        {"lat": 25.1505460, "lon": 121.7753336}, {"lat": 25.1503518, "lon": 121.7756554},
        {"lat": 25.1500774, "lon": 121.7753980}, {"lat": 25.1503372, "lon": 121.7751378},
        {"lat": 25.1505460, "lon": 121.7753336}]},
]
SKIP = {1498230143}  # OSM 7-Eleven: a shop inside LIB, drawn by LIB instead
elements = [e for e in elements if e.get("id") not in SKIP] + [
    {"type": "way", "id": t["id"], "tags": {"building": "university", "ref": t["ref"]},
     "geometry": t["geometry"]} for t in TRACED]

rel = next(e for e in elements if e["type"] == "relation" and e["id"] == CAMPUS_REL)
b = rel["bounds"]
lat0 = (b["minlat"] + b["maxlat"]) / 2
mx = 111_320 * math.cos(math.radians(lat0))
my = 110_540


def proj(p):
    return ((p["lon"] - b["minlon"]) * mx + PAD_M, (b["maxlat"] - p["lat"]) * my + PAD_M)


W = (b["maxlon"] - b["minlon"]) * mx + 2 * PAD_M
H = (b["maxlat"] - b["minlat"]) * my + 2 * PAD_M


def path(geom, close):
    pts = [proj(p) for p in geom]
    d = "M" + "L".join(f"{x:.1f} {y:.1f}" for x, y in pts)
    return d + ("Z" if close else "")


def ring_from(ways):
    segs = [list(w) for w in ways]
    ring = segs.pop(0)
    while segs:
        for i, s in enumerate(segs):
            if s[0] == ring[-1]:
                ring += s[1:]
            elif s[-1] == ring[-1]:
                ring += s[::-1][1:]
            else:
                continue
            segs.pop(i)
            break
        else:
            break
    return ring


campus_ring = [proj(p) for p in ring_from(m["geometry"] for m in rel["members"] if m["role"] == "outer")]


def inside(pt, ring):
    x, y = pt
    hit = False
    for (x1, y1), (x2, y2) in zip(ring, ring[1:] + ring[:1]):
        if (y1 > y) != (y2 > y) and x < (x2 - x1) * (y - y1) / (y2 - y1) + x1:
            hit = not hit
    return hit


def centroid(geom):
    pts = [proj(p) for p in geom[:-1]] or [proj(geom[0])]
    return sum(p[0] for p in pts) / len(pts), sum(p[1] for p in pts) / len(pts)


def area(geom):
    pts = [proj(p) for p in geom]
    return abs(sum(x1 * y2 - x2 * y1 for (x1, y1), (x2, y2) in zip(pts, pts[1:]))) / 2


def pts_path(pts):
    return "M" + "L".join(f"{x:.1f} {y:.1f}" for x, y in pts) + "Z"


def shoelace(pts):
    return abs(sum(x1 * y2 - x2 * y1 for (x1, y1), (x2, y2) in zip(pts, pts[1:] + pts[:1]))) / 2


def poly_centroid(pts):
    ring = pts[:-1] if pts[0] == pts[-1] else pts
    return sum(p[0] for p in ring) / len(ring), sum(p[1] for p in ring) / len(ring)


def split_long_axis(pts, cuts):
    """Cut a polygon across its longest edge direction; return pieces west->east."""
    ring = pts[:-1] if pts[0] == pts[-1] else pts
    (ax, ay), (bx, by) = max(zip(ring, ring[1:] + ring[:1]), key=lambda s: math.dist(s[0], s[1]))
    length = math.dist((ax, ay), (bx, by))
    ux, uy = (bx - ax) / length, (by - ay) / length
    if ux < 0:
        ux, uy = -ux, -uy  # axis points east
    ts = [x * ux + y * uy for x, y in ring]
    lo, hi = min(ts), max(ts)
    bounds = [lo] + [lo + (hi - lo) * c for c in cuts] + [hi]

    def clip(poly, cut, keep_low):
        out = []
        for p, q in zip(poly, poly[1:] + poly[:1]):
            tp, tq = p[0] * ux + p[1] * uy, q[0] * ux + q[1] * uy
            p_in = tp <= cut if keep_low else tp >= cut
            q_in = tq <= cut if keep_low else tq >= cut
            if p_in:
                out.append(p)
            if p_in != q_in:
                f = (cut - tp) / (tq - tp)
                out.append((p[0] + (q[0] - p[0]) * f, p[1] + (q[1] - p[1]) * f))
        return out

    return [clip(clip(ring, b0, False), b1, True) for b0, b1 in zip(bounds, bounds[1:])]


ROAD_W = {"primary": 11, "primary_link": 7, "secondary": 9, "tertiary": 8, "residential": 6,
          "unclassified": 6, "service": 4, "pedestrian": 4, "footway": 1.6, "path": 1.4,
          "steps": 1.6, "cycleway": 1.6, "track": 2}

layers = {k: [] for k in ["sea", "land", "green", "pitch", "road_casing", "road", "minor",
                         "pier", "bld_out", "bld", "bld_hi", "label", "label_hi"]}

for e in elements:
    if e["type"] != "way" or "geometry" not in e:
        continue
    t, g = e.get("tags", {}), e["geometry"]
    closed = g[0] == g[-1]
    if t.get("natural") == "coastline" and len(g) > 20:
        # land is on the left; this way runs east->west, so the sea lies north.
        pts = [proj(p) for p in g]
        far = 5000
        pts += [(pts[-1][0] - far, pts[-1][1]), (pts[-1][0] - far, -far),
                (pts[0][0] + far, -far), (pts[0][0] + far, pts[0][1])]
        layers["sea"].append(f'<path d="M{"L".join(f"{x:.1f} {y:.1f}" for x, y in pts)}Z" fill="{SEA}"/>')
    elif t.get("natural") == "water" or t.get("leisure") == "marina":
        layers["sea"].append(f'<path d="{path(g, True)}" fill="{SEA}"/>')
    elif t.get("leisure") in ("pitch", "swimming_pool") and closed:
        fill = "#BFD3B0" if t["leisure"] == "pitch" else SEA
        layers["pitch"].append(f'<path d="{path(g, True)}" fill="{fill}" stroke="#A8BE98" stroke-width="1"/>')
    elif (t.get("leisure") == "park" or t.get("natural") == "wood" or t.get("landuse") == "recreation_ground") and closed:
        layers["green"].append(f'<path d="{path(g, True)}" fill="{GREEN}"/>')
    elif t.get("man_made") in ("pier", "breakwater"):
        d = path(g, closed)
        layers["pier"].append(f'<path d="{d}" fill="{SAND_DEEP if closed else "none"}" stroke="#B9AC93" stroke-width="{1 if closed else 4}"/>')
    elif "highway" in t and t["highway"] in ROAD_W:
        w = ROAD_W[t["highway"]]
        d = path(g, False)
        if w >= 4:
            layers["road_casing"].append(f'<path d="{d}" stroke="{SAND_DEEP}" stroke-width="{w + 2}"/>')
            layers["road"].append(f'<path d="{d}" stroke="{ROAD}" stroke-width="{w}"/>')
        else:
            dash = ' stroke-dasharray="3 2"' if t["highway"] == "steps" else ""
            layers["minor"].append(f'<path d="{d}" stroke="#FFFFFF" stroke-width="{w}"{dash}/>')
    elif "building" in t and closed:
        pts = [proj(p) for p in g]
        on_campus = (inside(poly_centroid(pts), campus_ring) or t.get("building") in ("university", "college")
                     or "ref" in t or e["id"] in EXTRA_CAMPUS or e["id"] in RENAME)
        if e["id"] in SPLIT:
            spec = SPLIT[e["id"]]
            parts = [(f'{e["id"]}-{ref}', piece, OFFICIAL[ref], ref)
                     for piece, ref in zip(split_long_axis(pts, spec["cuts"]), spec["parts"])]
        else:
            name = RENAME.get(e["id"], {}).get("name", t.get("name"))
            ref = RENAME.get(e["id"], {}).get("ref", t.get("ref"))
            name = OFFICIAL.get(ref, name)
            parts = [(str(e["id"]), pts, name, ref)]
        for pid, ppts, name, ref in parts:
            hi = ref in HIGHLIGHT_REFS
            attrs = f'id="osm-{pid}" data-osm="{e["id"]}"'
            if name:
                attrs += f' data-name="{escape(name)}"'
            if ref:
                attrs += f' data-ref="{escape(ref)}"'
            title = f"{name or '未命名'}{f' ({ref})' if ref else ''}"
            cls, layer = (("bld hi", "bld_hi") if hi else ("bld", "bld") if on_campus else ("bld out", "bld_out"))
            layers[layer].append(f'<path {attrs} class="{cls}" d="{pts_path(ppts)}"><title>{escape(title)}</title></path>')
            if not on_campus:
                continue
            c = poly_centroid(ppts)
            if ref:
                label = f'<text class="ref" x="{c[0]:.1f}" y="{c[1] + 3.5:.1f}">{escape(ref)}</text>'
            elif name and shoelace(ppts) > 900:
                label = f'<text x="{c[0]:.1f}" y="{c[1] + 3:.1f}">{escape(name)}</text>'
            else:
                continue
            layers["label_hi" if hi else "label"].append(label)


xs, ys = zip(*[proj(p) for e in elements if e["type"] == "way" and "building" in e.get("tags", {})
                and ("ref" in e["tags"] or e["id"] in RENAME or inside(centroid(e["geometry"]), campus_ring)) for p in e["geometry"]])
vx, vy = min(xs) - PAD_M, min(ys) - PAD_M
vw, vh = max(xs) - min(xs) + 2 * PAD_M, max(ys) - min(ys) + 2 * PAD_M
campus_d = "M" + "L".join(f"{x:.1f} {y:.1f}" for x, y in campus_ring) + "Z"

svg = f'''<svg xmlns="http://www.w3.org/2000/svg" viewBox="{vx:.0f} {vy:.0f} {vw:.0f} {vh:.0f}" width="{vw * SCALE:.0f}" height="{vh * SCALE:.0f}">
<style>
  text {{ font-family: "Noto Sans TC", sans-serif; font-size: 8.5px; fill: {NAVY}; text-anchor: middle;
         paint-order: stroke; stroke: {SAND}; stroke-width: 2.4px; stroke-linejoin: round; }}
  .ref {{ font-family: "Barlow Condensed", sans-serif; font-weight: 700; font-size: 9.5px; letter-spacing: .04em; }}
  .unk {{ fill: #9A8F7A; font-size: 7px; }}
  .bld {{ fill: #C9CFDC; stroke: {NAVY}; stroke-opacity: .55; stroke-width: .8; }}
  .bld.out {{ fill: #E2D9C6; stroke: #C4B79E; stroke-opacity: 1; }}
  .bld.hi {{ fill: {GOLD}; stroke: {NAVY}; stroke-opacity: 1; stroke-width: 1.4; }}
  .hi-label text {{ font-size: 10px; font-weight: 700; }}
  .roads path, .minor path {{ fill: none; stroke-linecap: round; stroke-linejoin: round; }}
</style>
<rect x="-5000" y="-5000" width="20000" height="20000" fill="{SAND}"/>
<g>{"".join(layers["sea"])}</g>
<path d="{campus_d}" fill="#EFE6D3" stroke="{NAVY}" stroke-opacity=".25" stroke-width="1.2" stroke-dasharray="6 4"/>
<g>{"".join(layers["green"])}{"".join(layers["pitch"])}</g>
<g class="roads">{"".join(layers["road_casing"])}{"".join(layers["road"])}</g>
<g class="minor">{"".join(layers["minor"])}</g>
<g>{"".join(layers["pier"])}</g>
<g>{"".join(layers["bld_out"])}{"".join(layers["bld"])}{"".join(layers["bld_hi"])}</g>
<g>{"".join(layers["label"])}</g>
<g class="hi-label">{"".join(layers["label_hi"])}</g>
<g class="compass" transform="translate({vx + vw - 30:.0f} {vy + 30:.0f})"><path d="M0 14V-14M-6 -6L0 -14L6 -6" stroke="{NAVY}" stroke-width="2" fill="none"/><text y="28">N</text></g>
<g class="scalebar" transform="translate({vx + 15:.0f} {vy + vh - 15:.0f})"><path d="M0 0H100M0 -4V4M100 -4V4" stroke="{NAVY}" stroke-width="1.5"/><text x="50" y="-6">100 m</text></g>
<text class="attribution" x="{vx + vw - 8:.0f}" y="{vy + vh - 8:.0f}" style="text-anchor:end;font-size:8px">© OpenStreetMap contributors</text>
</svg>'''

open(out, "w").write(svg)
print(f"wrote {out}: {vw:.0f}x{vh:.0f} m, {len(svg) / 1024:.0f} KB")
