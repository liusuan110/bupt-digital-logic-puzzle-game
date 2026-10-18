"""Regenerate the final course diagrams from shared vector primitives.

Run with the bundled Python runtime (Pillow is required). SVG and Draw.io files
remain editable; PNG files are drawn at 2x resolution from the same coordinates.
No screenshots, source RTL or report documents are modified. Old module-block
diagram filenames are intentionally synchronized to the final architecture.
"""
from __future__ import annotations

import math
import shutil
from pathlib import Path
from xml.etree import ElementTree as ET

from PIL import Image, ImageDraw, ImageFont

ROOT = Path(__file__).resolve().parents[1]
OUT = ROOT / "figures"
SCALE = 2
FONT = Path("C:/Windows/Fonts/msyh.ttc")
BOLD = Path("C:/Windows/Fonts/msyhbd.ttc")
INK = "#000000"
EDGE = "#000000"
BLUE = "#ffffff"
GREEN = "#ffffff"
GOLD = "#ffffff"
RED = "#ffffff"
GRAY = "#ffffff"
WHITE = "#ffffff"


class Diagram:
    def __init__(self, name: str, width: int, height: int, title: str, subtitle: str):
        self.name, self.width, self.height = name, width, height
        self.svg = ET.Element("svg", xmlns="http://www.w3.org/2000/svg", width=str(width),
                              height=str(height), viewBox=f"0 0 {width} {height}")
        ET.SubElement(self.svg, "desc").text = (
            "Final RTL diagram, reviewed against puzzle_game_top.vhd, game_ctrl.vhd, "
            "layout_loader.vhd and piece_core.vhd; preview/display fix 2026-10-12."
        )
        defs = ET.SubElement(self.svg, "defs")
        marker = ET.SubElement(defs, "marker", id="arrow", viewBox="0 0 10 10", refX="9",
                               refY="5", markerWidth="9", markerHeight="9", orient="auto")
        ET.SubElement(marker, "path", d="M 0 0 L 10 5 L 0 10 z", fill=EDGE)
        ET.SubElement(self.svg, "rect", width=str(width), height=str(height), fill=WHITE)
        self.image = Image.new("RGB", (width * SCALE, height * SCALE), WHITE)
        self.draw = ImageDraw.Draw(self.image)
        self.mx = ET.Element("mxfile", host="app.diagrams.net", version="24.7.17")
        page = ET.SubElement(self.mx, "diagram", id=name, name=title)
        model = ET.SubElement(page, "mxGraphModel", dx=str(width), dy=str(height), grid="1",
                              gridSize="10", guides="1", tooltips="1", connect="1",
                              arrows="1", fold="1", page="1", pageScale="1",
                              pageWidth=str(width), pageHeight=str(height), math="0", shadow="0")
        self.mxroot = ET.SubElement(model, "root")
        ET.SubElement(self.mxroot, "mxCell", id="0")
        ET.SubElement(self.mxroot, "mxCell", id="1", parent="0")
        self.next_id = 2
        self.text(width / 2, 45, title, 38, bold=True)
        self.text(width / 2, 91, subtitle, 25, color=EDGE)

    def cell(self, style, value="", **attrs):
        c = ET.SubElement(self.mxroot, "mxCell", id=str(self.next_id), value=value,
                          style=style, parent="1", **attrs)
        self.next_id += 1
        return c

    def font(self, size, bold=False):
        return ImageFont.truetype(str(BOLD if bold else FONT), int(round(size * SCALE)))

    def text(self, x, y, lines, size=27, bold=False, color=INK, align="center", max_width=None):
        if isinstance(lines, str):
            lines = lines.split("\n")
        line_height = size * 1.42
        font = self.font(size, bold)
        widths = [self.draw.textlength(s, font=font) / SCALE for s in lines]
        if max_width is not None and max(widths, default=0) > max_width:
            raise ValueError(f"Text wider than {max_width}: {lines!r}")
        anchor = {"center": "middle", "left": "start", "right": "end"}[align]
        top_y = y - line_height * (len(lines) - 1) / 2
        node = ET.SubElement(self.svg, "text", x=str(x), y=str(top_y), fill=color,
                             **{"font-family": "Microsoft YaHei,SimSun,sans-serif",
                                "font-size": str(size), "font-weight": "700" if bold else "400",
                                "text-anchor": anchor, "dominant-baseline": "central"})
        for i, s in enumerate(lines):
            ET.SubElement(node, "tspan", x=str(x), y=str(top_y + i * line_height)).text = s
            self.draw.text((round(x * SCALE), round((top_y + i * line_height) * SCALE)), s,
                           font=font, fill=color, anchor={"center": "mm", "left": "lm", "right": "rm"}[align])
        w = max(widths, default=0) + 12
        h = len(lines) * line_height + 4
        left = x - w / 2 if align == "center" else x if align == "left" else x - w
        c = self.cell(f"text;html=0;strokeColor=none;fillColor=none;align={align};verticalAlign=middle;"
                      f"whiteSpace=wrap;rounded=0;fontFamily=Microsoft YaHei;fontSize={size};"
                      f"fontColor={color};fontStyle={1 if bold else 0};spacing=0;", "\n".join(lines), vertex="1")
        ET.SubElement(c, "mxGeometry", x=str(left), y=str(y - h / 2), width=str(w), height=str(h), **{"as": "geometry"})

    def shape(self, x, y, w, h, fill=BLUE, diamond=False, radius=16):
        if diamond:
            pts = [(x + w / 2, y), (x + w, y + h / 2), (x + w / 2, y + h), (x, y + h / 2)]
            ET.SubElement(self.svg, "polygon", points=" ".join(f"{a},{b}" for a, b in pts),
                          fill=fill, stroke=EDGE, **{"stroke-width": "2.5"})
            self.draw.polygon([(a * SCALE, b * SCALE) for a, b in pts], fill=fill,
                              outline=EDGE, width=round(2.5 * SCALE))
        else:
            ET.SubElement(self.svg, "rect", x=str(x), y=str(y), width=str(w), height=str(h),
                          rx=str(radius), fill=fill, stroke=EDGE, **{"stroke-width": "2.5"})
            self.draw.rounded_rectangle((x * SCALE, y * SCALE, (x + w) * SCALE, (y + h) * SCALE),
                                        radius=radius * SCALE, fill=fill, outline=EDGE, width=round(2.5 * SCALE))
        c = self.cell(f"{'rhombus' if diamond else 'rounded=1;arcSize=9'};whiteSpace=wrap;html=0;"
                      f"fillColor={fill};strokeColor={EDGE};strokeWidth=2.5;", vertex="1")
        ET.SubElement(c, "mxGeometry", x=str(x), y=str(y), width=str(w), height=str(h), **{"as": "geometry"})

    def box(self, x, y, w, h, title, body=(), fill=BLUE, title_size=30, body_size=27):
        self.shape(x, y, w, h, fill)
        if not body:
            self.text(x + w / 2, y + h / 2, title, title_size, bold=True, max_width=w - 24)
            return
        title_lines = title.split("\n")
        title_h = title_size * 1.42 * len(title_lines)
        body_h = body_size * 1.42 * len(body)
        total = title_h + 12 + body_h
        top = y + (h - total) / 2
        self.text(x + w / 2, top + title_h / 2, title_lines, title_size, bold=True, max_width=w - 30)
        self.text(x + w / 2, top + title_h + 12 + body_h / 2, body, body_size, max_width=w - 30)

    def decision(self, x, y, w, h, text, fill=GOLD, size=28):
        self.shape(x, y, w, h, fill, diamond=True)
        self.text(x + w / 2, y + h / 2, text, size, bold=True, max_width=w * .67)

    def arrow(self, pts, label=None, label_at=None, dashed=False):
        attrs = {"points": " ".join(f"{x},{y}" for x, y in pts), "fill": "none", "stroke": EDGE,
                 "stroke-width": "3", "stroke-linejoin": "round", "marker-end": "url(#arrow)"}
        if dashed:
            attrs["stroke-dasharray"] = "10 7"
        ET.SubElement(self.svg, "polyline", **attrs)
        scaled = [(round(x * SCALE), round(y * SCALE)) for x, y in pts]
        if not dashed:
            self.draw.line(scaled, fill=EDGE, width=3 * SCALE, joint="curve")
        else:
            for (x1, y1), (x2, y2) in zip(scaled, scaled[1:]):
                length = math.hypot(x2 - x1, y2 - y1)
                for s in range(0, round(length), 17 * SCALE):
                    e = min(length, s + 10 * SCALE)
                    self.draw.line((x1 + (x2 - x1) * s / length, y1 + (y2 - y1) * s / length,
                                    x1 + (x2 - x1) * e / length, y1 + (y2 - y1) * e / length), fill=EDGE, width=3 * SCALE)
        a, b = pts[-2:]
        angle = math.atan2(b[1] - a[1], b[0] - a[0])
        p = [(b[0] * SCALE, b[1] * SCALE)]
        for delta in (-.48, .48):
            p.append(((b[0] - 18 * math.cos(angle + delta)) * SCALE,
                      (b[1] - 18 * math.sin(angle + delta)) * SCALE))
        self.draw.polygon(p, fill=EDGE)
        c = self.cell(f"edgeStyle=none;html=0;rounded=0;endArrow=block;endFill=1;strokeWidth=3;"
                      f"strokeColor={EDGE};{'dashed=1;' if dashed else ''}", edge="1")
        g = ET.SubElement(c, "mxGeometry", relative="1", **{"as": "geometry"})
        ET.SubElement(g, "mxPoint", x=str(pts[0][0]), y=str(pts[0][1]), **{"as": "sourcePoint"})
        ET.SubElement(g, "mxPoint", x=str(pts[-1][0]), y=str(pts[-1][1]), **{"as": "targetPoint"})
        if len(pts) > 2:
            arr = ET.SubElement(g, "Array", **{"as": "points"})
            for px, py in pts[1:-1]:
                ET.SubElement(arr, "mxPoint", x=str(px), y=str(py))
        if label:
            self.label(*label_at, label)

    def label(self, x, y, text, size=24):
        lines = text.split("\n")
        width = max(self.draw.textlength(line, font=self.font(size)) / SCALE for line in lines) + 20
        height = len(lines) * size * 1.42 + 6
        ET.SubElement(self.svg, "rect", x=str(x - width / 2), y=str(y - height / 2), width=str(width),
                      height=str(height), fill=WHITE)
        self.draw.rectangle(((x - width / 2) * SCALE, (y - height / 2) * SCALE,
                             (x + width / 2) * SCALE, (y + height / 2) * SCALE), fill=WHITE)
        c = self.cell("rounded=0;fillColor=#ffffff;strokeColor=none;", vertex="1")
        ET.SubElement(c, "mxGeometry", x=str(x - width / 2), y=str(y - height / 2),
                      width=str(width), height=str(height), **{"as": "geometry"})
        self.text(x, y, lines, size)

    def save(self):
        OUT.mkdir(exist_ok=True)
        ET.indent(self.svg)
        ET.indent(self.mx)
        (OUT / f"{self.name}.svg").write_bytes(ET.tostring(self.svg, encoding="utf-8", xml_declaration=True))
        (OUT / f"{self.name}.drawio").write_bytes(ET.tostring(self.mx, encoding="utf-8", xml_declaration=True))
        self.image.save(OUT / f"{self.name}.png", dpi=(300, 300), optimize=True)
        print(f"{self.name}: {self.width} x {self.height} SVG; {self.image.width} x {self.image.height} PNG")


def architecture():
    d = Diagram("system_architecture_current", 1400, 1560,
                "系统总体框图", "50 MHz 单时钟 · 模块划分与主要数据流")
    d.arrow([(620, 320), (780, 320)], "ce_1ms", (700, 292))
    d.arrow([(340, 380), (340, 470)], "ce_1s：仅自检", (340, 425))
    d.arrow([(1060, 380), (1060, 420), (570, 420), (570, 470)], "key_valid / key_code", (1000, 420))
    d.arrow([(620, 530), (780, 530)], "state / level", (700, 500))
    d.arrow([(340, 600), (340, 700)], "state / level", (340, 650))
    d.arrow([(1060, 600), (1060, 700)], "layout / orientation / pattern", (1060, 650))
    d.arrow([(60, 770), (22, 770), (22, 530), (60, 530)])
    d.label(36, 645, "完成\n错误")
    d.arrow([(340, 840), (340, 940)], "move / complete", (340, 890))
    d.arrow([(1060, 840), (1060, 940)], "move / lock", (1060, 890))
    d.arrow([(340, 1060), (340, 1160)], "steps / score", (340, 1110))
    d.arrow([(340, 1280), (340, 1380)], "frame / piece_mode", (340, 1330))
    d.arrow([(1060, 1280), (1060, 1380)], "digits[31:0]", (1060, 1330))
    d.box(60, 130, 1280, 90, "clk_i / SW7：公共时钟、复位与输出门控", title_size=30)
    d.box(60, 260, 560, 120, "tick_gen", ["共享分频与 2 Hz 闪烁"], title_size=31, body_size=28)
    d.box(780, 260, 560, 120, "keypad_ctrl", ["扫描 / 同步 / 消抖"], title_size=31, body_size=28)
    d.box(60, 470, 560, 130, "game_ctrl", ["六状态 / 三级限时 / 重装秒相位"], title_size=31, body_size=27)
    d.box(780, 470, 560, 130, "layout_loader", ["PREVIEW 入口锁存布局"], title_size=31, body_size=28)
    d.box(60, 700, 1280, 140, "piece_core（内含目标解常量包）",
          ["PLAY 入口装载；动作合法性检查与兼容完整解确认"], title_size=32, body_size=28)
    d.box(60, 940, 560, 120, "score_ctrl", ["计步 / 扣分；使用 ce_game_1s"], title_size=31, body_size=27)
    d.box(780, 940, 560, 120, "buzzer_ctrl", ["操作与状态事件 → 音效"], title_size=31, body_size=28)
    d.box(60, 1160, 1280, 120, "puzzle_game_top：显示组合逻辑", ["按状态组织点阵图案与数码管字段"], title_size=31, body_size=28)
    d.box(60, 1380, 560, 120, "matrix_driver", ["帧/拼片行数据 → 点阵扫描"], title_size=31, body_size=28)
    d.box(780, 1380, 560, 120, "seg_driver", ["digits → 数码管扫描"], title_size=31, body_size=28)
    d.save()


def state_machine():
    d = Diagram("state_machine_current", 1200, 1010,
                "游戏控制状态转移图", "六状态 · 三级关卡")
    d.arrow([(400, 250), (800, 250)], "自检结束", (600, 220))
    d.arrow([(970, 310), (970, 390), (630, 390), (630, 450)], "按 7", (1000, 360))
    d.arrow([(630, 570), (630, 690)], "5 s 结束", (630, 630))
    d.arrow([(400, 750), (150, 750), (150, 510), (400, 510)], "前两关完成\n关卡 +1", (280, 650))
    d.arrow([(530, 810), (530, 860), (250, 860), (250, 890)], "第三关完成", (310, 835))
    d.arrow([(730, 810), (730, 860), (970, 860), (970, 890)], "错误确认 / 超时", (935, 835))
    d.box(60, 190, 340, 120, "SELF_TEST", ["2 s 自检"], title_size=32, body_size=30)
    d.box(800, 190, 340, 120, "STANDBY", ["等待开始"], title_size=32, body_size=30)
    d.box(400, 450, 460, 120, "PREVIEW", ["预览目标 5 s"], title_size=32, body_size=30)
    d.box(400, 690, 460, 120, "PLAY", ["操作与限时 30 / 40 / 50 s"], title_size=32, body_size=29)
    d.box(60, 890, 380, 90, "WIN：保持结局", title_size=32)
    d.box(780, 890, 380, 90, "LOSE：保持结局", title_size=32)
    d.save()


def control_flow():
    d = Diagram("puzzle_game_program_flowchart", 1200, 1420,
                "程序主控制流程", "自检 → 预览 → 拼图 → 关卡与结局")
    d.arrow([(540, 240), (540, 300)])
    d.arrow([(540, 390), (540, 460)])
    d.arrow([(540, 550), (540, 620)])
    d.arrow([(540, 730), (540, 800)])
    d.arrow([(760, 880), (900, 880)], "是", (830, 850))
    d.arrow([(540, 960), (540, 1030)], "否", (580, 995))
    d.arrow([(320, 1110), (150, 1110), (150, 675), (340, 675)], "否", (270, 1080))
    d.arrow([(540, 1190), (540, 1260)], "是", (580, 1225))
    d.arrow([(1010, 960), (1010, 1030)], "是", (1050, 995))
    d.arrow([(1120, 880), (1160, 880), (1160, 1220), (1010, 1220), (1010, 1260)], "否", (1150, 1110))
    d.arrow([(1010, 1350), (1010, 1390), (220, 1390), (220, 505), (340, 505)])
    d.box(340, 150, 400, 90, "自检 2 s", title_size=34)
    d.box(340, 300, 400, 90, "待机：等待开始", title_size=32)
    d.box(340, 460, 400, 90, "预览目标 5 s", title_size=34)
    d.box(340, 620, 400, 110, "PLAY", ["处理操作与倒计时"], title_size=34, body_size=30)
    d.decision(320, 800, 440, 160, "本关完成？", size=32)
    d.decision(900, 800, 220, 160, "第三关？", size=29)
    d.decision(320, 1030, 440, 160, "错误或超时？", size=31)
    d.box(340, 1260, 400, 90, "LOSE", title_size=34)
    d.box(900, 1030, 220, 90, "WIN", title_size=34)
    d.box(850, 1260, 320, 90, "关卡 +1", title_size=34)
    d.save()


def piece_flow():
    d = Diagram("piece_operation_flowchart", 1400, 1250,
                "拼片动作与多解确认流程", "选择、候选检查与完整解集合过滤")
    d.arrow([(700, 230), (700, 290)])
    d.arrow([(480, 370), (230, 370), (230, 510)], "选择", (290, 340))
    d.arrow([(700, 450), (700, 510)], "移动 / 旋转", (830, 480))
    d.arrow([(920, 370), (1160, 370), (1160, 510)], "确认", (1110, 340))
    d.arrow([(700, 610), (700, 700)])
    d.arrow([(1160, 610), (1160, 700)])
    d.arrow([(480, 780), (330, 780), (330, 940)], "否", (405, 750))
    d.arrow([(700, 860), (700, 940)], "是", (740, 900))
    d.arrow([(980, 780), (950, 780), (950, 1095), (1030, 1095)], "是", (960, 920))
    d.arrow([(1160, 860), (1160, 940)], "否", (1200, 900))
    d.arrow([(230, 610), (65, 610), (65, 1180), (500, 1180)])
    d.arrow([(330, 1030), (330, 1180), (500, 1180)])
    d.arrow([(700, 1030), (700, 1135)])
    d.arrow([(1160, 1140), (1160, 1180), (900, 1180)])
    d.box(470, 140, 460, 90, "PLAY：有效按键事件", title_size=32)
    d.decision(480, 290, 440, 160, "操作类型？", size=32)
    d.box(80, 510, 300, 100, "选择未锁定拼片", title_size=30)
    d.box(480, 510, 440, 100, "候选移动 / 旋转", title_size=32)
    d.box(980, 510, 360, 100, "过滤兼容完整解", title_size=31)
    d.decision(480, 700, 440, 160, "动作合法？", size=32)
    d.decision(980, 700, 360, 160, "集合非空？", size=31)
    d.box(180, 940, 300, 90, "保持原状态", title_size=31)
    d.box(500, 940, 400, 90, "提交候选", title_size=32)
    d.box(1030, 940, 260, 90, "LOSE", title_size=32)
    d.box(1030, 1050, 260, 90, "锁定 / 更新集合", title_size=27)
    d.box(500, 1135, 400, 90, "返回 PLAY 主流程", title_size=30)
    d.save()


def validate_rtl():
    top = (ROOT / "puzzle_game_top.vhd").read_text(encoding="utf-8-sig")
    ctrl = (ROOT / "game_ctrl.vhd").read_text(encoding="utf-8-sig")
    piece = (ROOT / "piece_core.vhd").read_text(encoding="utf-8-sig")
    assert 'ce_1s_i          => ce_game_1s' in top
    assert 'digits(31 downto 28) <= time_ones' in top
    assert 'second_phase <= G_CLK_HZ - 1' in ctrl
    assert 'elsif previous_state /= C_STATE_PLAY then' in piece
    assert 'x"3C4281A599423C00"' in top


def main():
    validate_rtl()
    architecture()
    state_machine()
    control_flow()
    piece_flow()
    for old in ("puzzle_game_module_block_diagram", "puzzle_game_module_block_diagram_clean", "puzzle_game_module_block_diagram_simple"):
        for suffix in (".svg", ".png", ".drawio"):
            shutil.copyfile(OUT / ("system_architecture_current" + suffix), OUT / (old + suffix))
        print(f"Synchronized legacy module diagram alias: {old}")


if __name__ == "__main__":
    main()
