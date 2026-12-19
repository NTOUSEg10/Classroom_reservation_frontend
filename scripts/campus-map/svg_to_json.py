"""Reduce the generated campus SVG to the JSON the map component draws.

Usage: python3 svg_to_json.py campus.svg ../../static/map/campus.json
Coordinates are metres (1 unit = 1 m), rounded to whole metres.
Data © OpenStreetMap contributors (ODbL).
"""

import json
import re
import sys

src, out = sys.argv[1], sys.argv[2]
svg = open(src, encoding="utf-8").read()
vb = [round(float(v)) for v in re.search(r'viewBox="([^"]+)"', svg).group(1).split()]


def rnd(d):
    return re.sub(r"-?\d+\.\d+", lambda m: str(round(float(m.group()))), d)


buildings = []
for m in re.finditer(r'<path ([^>]*class="bld[^"]*"[^>]*)>', svg):
    attrs = m.group(1)
    d = re.search(r' d="([^"]+)"', attrs).group(1)
    ref = re.search(r'data-ref="([^"]+)"', attrs)
    name = re.search(r'data-name="([^"]+)"', attrs)
    nums = list(map(float, re.findall(r"-?\d+\.?\d*", d)))
    xs, ys = nums[0::2], nums[1::2]
    buildings.append(
        {
            "ref": ref.group(1) if ref else None,
            "name": name.group(1) if name else None,
            "d": rnd(d),
            # off campus: drawn faintly, never clickable
            "out": "out" in re.search(r'class="([^"]+)"', attrs).group(1),
            "box": [round(min(xs)), round(min(ys)), round(max(xs) - min(xs)), round(max(ys) - min(ys))],
        }
    )
data = {
    "view_box": vb,
    "attribution": "© OpenStreetMap contributors",
    "sea": [rnd(d) for d in re.findall(r'<path d="([^"]+)" fill="#CFE0E3"/>', svg)],
    "roads": [[rnd(d), int(w)] for d, w in re.findall(r'<path d="([^"]+)" stroke="#FFFFFF" stroke-width="(\d+)"/>', svg)],
    "pitches": [rnd(d) for d in re.findall(r'<path d="([^"]+)" fill="#BFD3B0"', svg)],
    "buildings": buildings,
}
open(out, "w", encoding="utf-8").write(json.dumps(data, ensure_ascii=False, separators=(",", ":")) + "\n")
print(f"{len(buildings)} buildings, {len(data['roads'])} roads -> {out}")
