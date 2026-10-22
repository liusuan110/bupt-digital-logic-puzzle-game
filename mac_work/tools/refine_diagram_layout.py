#!/usr/bin/env python3
"""Regenerate the four local SVGs with uninterrupted connectors.

The frozen repository diagrams remain the source of node text and topology.
Only local font families, label positions and connector routing change.
Labels never have opaque background rectangles. Conservative font bounds are
checked against every connector segment and its arrowhead before writing.
"""
from __future__ import annotations

import hashlib
import json
import math
from pathlib import Path
import xml.etree.ElementTree as ET

from PIL import ImageFont

NS = "http://www.w3.org/2000/svg"
ET.register_namespace("", NS)
ROOT = Path(__file__).resolve().parents[2]
NAMES = ("system_architecture_current", "state_machine_current",
         "puzzle_game_program_flowchart", "piece_operation_flowchart")
FAMILY = "Times New Roman,Hiragino Sans GB,SimSun,serif"
FONT_DIR = Path("/System/Library/Fonts")


def tag(node):
    return node.tag.rsplit("}", 1)[-1]


def content(node):
    return "\n".join(t.text or "" for t in node if tag(t) == "tspan")


def locate(svg, value):
    found = [n for n in svg if tag(n) == "text" and content(n) == value]
    assert len(found) == 1, (value, len(found))
    return found[0]


def place(svg, value, x=None, y=None, anchor=None):
    node = locate(svg, value)
    old_y = float(node.get("y"))
    if x is not None:
        node.set("x", str(x))
    if y is not None:
        node.set("y", str(y))
    if anchor:
        node.set("text-anchor", anchor)
    for span in node:
        if x is not None:
            span.set("x", str(x))
        if y is not None:
            span.set("y", str(float(span.get("y")) + y - old_y))


def reroute(svg, before, after):
    found = [n for n in svg if tag(n) == "polyline" and n.get("points") == before]
    assert len(found) == 1, before
    found[0].set("points", after)


def optimize(name, svg):
    # Removing the old masks alone is insufficient: move all affected labels.
    for node in list(svg):
        if tag(node) == "rect" and node.get("x") and not node.get("stroke"):
            svg.remove(node)
        if tag(node) == "text":
            node.set("font-family", FAMILY)
    if name == "system_architecture_current":
        place(svg, "ce_1s：仅自检", x=367, anchor="start")
        reroute(svg, "1060,380 1060,420 570,420 570,470",
                "1060,380 1060,430 570,430 570,470")
        place(svg, "key_valid / key_code", x=810, y=400)
        # There are two state/level labels: the first is above a horizontal
        # arrow, while the second belongs to the vertical game-to-piece path.
        states = [n for n in svg if tag(n) == "text" and content(n) == "state / level"]
        horizontal = next(n for n in states if float(n.get("y")) == 500)
        horizontal.set("y", "490")
        for t in horizontal:
            t.set("y", "490")
        vertical = next(n for n in states if float(n.get("y")) == 650)
        vertical.set("x", "367")
        vertical.set("text-anchor", "start")
        for t in vertical:
            t.set("x", "367")
        place(svg, "layout / orientation / pattern", x=1032, anchor="end")
        place(svg, "完成\n错误", x=70, anchor="start")
        place(svg, "move / complete", x=367, anchor="start")
        place(svg, "move / lock", x=1032, anchor="end")
        place(svg, "steps / score", x=367, anchor="start")
        place(svg, "frame / piece_mode", x=367, anchor="start")
        place(svg, "digits[31:0]", x=1032, anchor="end")
    elif name == "state_machine_current":
        place(svg, "按 7", x=1002, anchor="start")
        place(svg, "5 s 结束", x=662, anchor="start")
    elif name == "puzzle_game_program_flowchart":
        place(svg, "PLAY", y=651)
        place(svg, "处理操作与倒计时", y=700)
        # Keep the next-level return outside the PLAY retry return so they
        # cannot form an accidental junction at (220, 675).
        reroute(svg, "320,1110 150,1110 150,675 340,675",
                "320,1110 220,1110 220,675 340,675")
        reroute(svg, "1010,1350 1010,1390 220,1390 220,505 340,505",
                "1010,1350 1010,1390 100,1390 100,505 340,505")
        labels = [n for n in svg if tag(n) == "text" and content(n) == "否"]
        right = next(n for n in labels if float(n.get("x")) == 1150)
        right.set("x", "1110")
        right.set("y", "1170")
        right.set("text-anchor", "end")
        for t in right:
            t.set("x", "1110")
            t.set("y", "1170")
    elif name == "piece_operation_flowchart":
        labels = [n for n in svg if tag(n) == "text" and content(n) == "是"]
        yes = next(n for n in labels if float(n.get("x")) == 960)
        yes.set("x", "978")
        yes.set("text-anchor", "start")
        for t in yes:
            t.set("x", "978")


def points(raw):
    return [tuple(map(float, p.split(","))) for p in raw.split()]


def overlap_segment(rect, a, b):
    x0, y0, x1, y1 = rect
    if a[0] == b[0]:
        return x0 <= a[0] <= x1 and max(y0, min(a[1], b[1])) <= min(y1, max(a[1], b[1]))
    if a[1] == b[1]:
        return y0 <= a[1] <= y1 and max(x0, min(a[0], b[0])) <= min(x1, max(a[0], b[0]))
    # Used only for the triangular arrowhead edges.
    lo, hi = 0.0, 1.0
    for d, start, lower, upper in ((b[0]-a[0], a[0], x0, x1),
                                  (b[1]-a[1], a[1], y0, y1)):
        if not d:
            if not lower <= start <= upper:
                return False
        else:
            p, q = sorted(((lower-start)/d, (upper-start)/d))
            lo, hi = max(lo, p), min(hi, q)
            if lo > hi:
                return False
    return True


def text_bounds(node):
    size = float(node.get("font-size"))
    bold = node.get("font-weight") == "700"
    latin = ImageFont.truetype(str(FONT_DIR / "Supplemental" /
                                  ("Times New Roman Bold.ttf" if bold else "Times New Roman.ttf")), round(size))
    cjk = ImageFont.truetype(str(FONT_DIR / "Hiragino Sans GB.ttc"), round(size))
    for span in node:
        value = span.text or ""
        # Sum per-glyph widths without kerning, then pad for font fallback and
        # dominant-baseline variation. This deliberately overestimates ink.
        width = sum((latin if ord(c) < 128 else cjk).getlength(c) for c in value) + 4
        x, y = float(span.get("x")), float(span.get("y"))
        anchor = node.get("text-anchor", "start")
        left = x - (width / 2 if anchor == "middle" else width if anchor == "end" else 0)
        yield (left, y-size*.62-1, left+width, y+size*.62+1), value


def validate(svg):
    edges = [points(n.get("points")) for n in svg if tag(n) == "polyline"]
    checked = 0
    violations = []
    for node in svg:
        if tag(node) != "text":
            continue
        for bounds, value in text_bounds(node):
            checked += 1
            # Add 4 px beyond conservative text bounds and half the line width.
            pad = 5.5
            rect = (bounds[0]-pad, bounds[1]-pad, bounds[2]+pad, bounds[3]+pad)
            for i, edge in enumerate(edges):
                if any(overlap_segment(rect, a, b) for a, b in zip(edge, edge[1:])):
                    violations.append((value, i, "line"))
                a, b = edge[-2:]
                dx, dy = b[0]-a[0], b[1]-a[1]
                length = math.hypot(dx, dy)
                ux, uy = dx/length, dy/length
                tip = (b[0]+2.7*ux, b[1]+2.7*uy)
                back = (b[0]-24.3*ux, b[1]-24.3*uy)
                tri = [tip, (back[0]-13.5*uy, back[1]+13.5*ux),
                       (back[0]+13.5*uy, back[1]-13.5*ux)]
                if any(overlap_segment(rect, tri[j], tri[(j+1)%3]) for j in range(3)):
                    violations.append((value, i, "arrowhead"))
    assert not violations, violations
    return {"textLinesChecked": checked, "connectorPathsChecked": len(edges),
            "lineAndArrowheadTextConflicts": 0, "opaqueLabelMasks": 0,
            "method": "Conservative Times/Hiragino glyph bounds, 5.5px extra clearance, all line segments and arrowhead outlines"}


def main():
    manifest = []
    for name in NAMES:
        source = ROOT / "figures" / (name + ".svg")
        svg = ET.fromstring(source.read_bytes())
        before_text = [content(n) for n in svg if tag(n) == "text"]
        before_edges = [points(n.get("points")) for n in svg if tag(n) == "polyline"]
        optimize(name, svg)
        assert before_text == [content(n) for n in svg if tag(n) == "text"]
        after_edges = [points(n.get("points")) for n in svg if tag(n) == "polyline"]
        assert len(before_edges) == len(after_edges)
        assert all((a[0], a[-1]) == (b[0], b[-1]) for a, b in zip(before_edges, after_edges))
        result = validate(svg)
        ET.indent(svg, space="  ")
        out = ROOT / "mac_work/figures" / (name + ".svg")
        ET.ElementTree(svg).write(out, encoding="utf-8", xml_declaration=True)
        manifest.append({"name": name, "sourceSvgSha256": hashlib.sha256(source.read_bytes()).hexdigest(),
                         "localSvgSha256": hashlib.sha256(out.read_bytes()).hexdigest(),
                         "onlyFontFamilyChanged": False, "fontNormalized": True,
                         "nodeTextAndEdgeCountPreserved": True, "edgeEndpointsPreserved": True, "layoutOptimized": True, **result})
    (ROOT / "mac_work/tools/diagram_font_manifest.json").write_text(
        json.dumps(manifest, ensure_ascii=False, indent=2) + "\n")
    print(json.dumps(manifest, ensure_ascii=False, indent=2))


if __name__ == "__main__":
    main()
