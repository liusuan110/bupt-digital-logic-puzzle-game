"""Render publication figures from retained, actual Quartus VCD exports.

This renderer does not edit RTL, traces, manifests, or verification summaries.
PNG and SVG use identical geometry. Run with the bundled Python interpreter.
"""
from bisect import bisect_right
from pathlib import Path
import html
import json
import re
from PIL import Image, ImageDraw, ImageFont

ROOT = Path(__file__).resolve().parents[1]
RESULTS = ROOT / "simulation" / "results"
OUT = ROOT / "figures"
FONT = "C:/Windows/Fonts/msyh.ttc"
MONO = "C:/Windows/Fonts/consola.ttf"
BLUE, GREEN, RED, GREY = "#356795", "#527956", "#a9564a", "#56616d"


class Vcd:
    def __init__(self, filename):
        self.filename = filename
        source = (RESULTS / filename).read_text(encoding="utf-8")
        if "QUARTUS_VCD_EXPORT" not in source:
            raise ValueError("Only actual Quartus result exports may be plotted")
        scale = re.search(r"\$timescale\s+(\d+)\s*(ps|ns|us)\s+\$end", source)
        self.unit = int(scale[1]) * {"ps": .001, "ns": 1, "us": 1000}[scale[2]]
        self.signals, self.changes, self.times = {}, {}, {}
        definition, time = True, 0.0
        for raw in source.splitlines():
            line = raw.strip()
            if definition and line.startswith("$var "):
                match = re.match(r"\$var\s+\w+\s+(\d+)\s+(\S+)\s+(.+?)\s+\$end", line)
                if match:
                    width, ident, name = match.groups()
                    name = re.sub(r"^\\\|[^|]+\|", "", name).strip()
                    self.signals[name] = (ident, int(width))
                    self.changes[ident] = []
            elif line == "$enddefinitions $end":
                definition = False
            elif not definition and line.startswith("#"):
                time = int(line[1:]) * self.unit
            elif not definition:
                match = re.match(r"b([01xXzZ]+)\s+(\S+)$", line)
                if match is None:
                    match = re.match(r"([01xXzZ])(\S+)$", line)
                if match and match[2] in self.changes:
                    self.changes[match[2]].append((time, match[1].lower()))
        for ident, changes in self.changes.items():
            self.times[ident] = [t for t, _ in changes]
        self.end = time

    def ids(self, name, width=1):
        for direct in (name, f"{name} [{width - 1}:0]"):
            if direct in self.signals and self.signals[direct][1] == width:
                return [self.signals[direct][0]]
        return [self.signals[f"{name}[{bit}]"][0] for bit in range(width - 1, -1, -1)]

    def value(self, name, width, time):
        values = []
        for ident in self.ids(name, width):
            i = bisect_right(self.times[ident], time) - 1
            values.append(self.changes[ident][i][1] if i >= 0 else "x")
        return "".join(values).rjust(width, "0")

    def timeline(self, name, width, start, end):
        times = {start}
        for ident in self.ids(name, width):
            times.update(t for t in self.times[ident] if start < t < end)
        result, previous = [], None
        for time in sorted(times):
            value = self.value(name, width, time)
            if value != previous:
                result.append((time, value))
                previous = value
        return result

    def rises(self, name):
        data = self.changes[self.ids(name)[0]]
        previous, result = "x", []
        for t, value in data:
            if value == "1" and previous != "1":
                result.append(t)
            previous = value
        return result


class Canvas:
    def __init__(self, width, height):
        self.width, self.height = width, height
        self.image = Image.new("RGB", (width, height), "white")
        self.draw = ImageDraw.Draw(self.image)
        self.parts = [f'<svg xmlns="http://www.w3.org/2000/svg" width="{width}" height="{height}" viewBox="0 0 {width} {height}">', '<rect width="100%" height="100%" fill="white"/>']

    def line(self, points, color=GREY, width=2):
        self.draw.line(points, fill=color, width=width)
        s = " ".join(f"{x:.3f},{y:.3f}" for x, y in points)
        self.parts.append(f'<polyline points="{s}" fill="none" stroke="{color}" stroke-width="{width}"/>')

    def polygon(self, points, fill, outline):
        self.draw.polygon(points, fill=fill)
        self.draw.line(points + [points[0]], fill=outline, width=2)
        s = " ".join(f"{x:.3f},{y:.3f}" for x, y in points)
        self.parts.append(f'<polygon points="{s}" fill="{fill}" stroke="{outline}" stroke-width="2"/>')

    def text(self, x, y, text, size=22, color="#26313d", anchor="left", mono=False):
        font = ImageFont.truetype(MONO if mono else FONT, size)
        bbox = self.draw.textbbox((0, 0), text, font=font)
        length = bbox[2] - bbox[0]
        xx = x - length / 2 if anchor == "middle" else x - length if anchor == "right" else x
        self.draw.text((xx, y - bbox[1]), text, font=font, fill=color)
        svg_anchor = {"left": "start", "middle": "middle", "right": "end"}[anchor]
        family = "Consolas" if mono else "Microsoft YaHei"
        self.parts.append(f'<text x="{x}" y="{y + size * .85}" text-anchor="{svg_anchor}" font-family="{family},sans-serif" font-size="{size}" fill="{color}">{html.escape(text)}</text>')
        return length

    def save(self, stem):
        self.parts.append("</svg>")
        self.image.save(OUT / f"{stem}.png", dpi=(240, 240))
        (OUT / f"{stem}.svg").write_text("\n".join(self.parts), encoding="utf-8")


def dec(raw):
    return str(int(raw, 2)) if set(raw) <= {"0", "1"} else raw


def hexa(raw):
    return f"0x{int(raw, 2):0{(len(raw) + 3) // 4}X}" if set(raw) <= {"0", "1"} else raw


STATE = {"000": "SELF", "001": "WAIT", "010": "PRE", "011": "PLAY", "100": "WIN", "101": "LOSE"}
KEY = {"0000": "ROT", "0100": "LEFT", "0110": "RIGHT", "1001": "OK", "1111": "NONE", "0101": "SEL"}


def lane(vcd, name, width=1, label=None, formatter=dec, color=BLUE):
    return dict(vcd=vcd, name=name, width=width, label=label or name, formatter=formatter, color=color)


def bcd(vcd, prefix, label):
    return dict(vcd=vcd, width=8, label=label, bcd=prefix, formatter=dec, color=GREEN)


def timeline(item, start, end):
    vcd = item["vcd"]
    if "bcd" not in item:
        return vcd.timeline(item["name"], item["width"], start, end)
    prefix = item["bcd"]
    ts = sorted({t for name in (f"{prefix}_tens_o", f"{prefix}_ones_o") for t, _ in vcd.timeline(name, 4, start, end)})
    result = []
    for t in ts:
        bits = vcd.value(f"{prefix}_tens_o", 4, t) + vcd.value(f"{prefix}_ones_o", 4, t)
        value = f"{int(bits[:4], 2) * 10 + int(bits[4:], 2):08b}" if set(bits) <= {"0", "1"} else bits
        if not result or value != result[-1][1]:
            result.append((t, value))
    return result


def panel_height(lanes):
    return 112 + len(lanes) * 65


def render(stem, title, subtitle, panels, footer):
    width, left, right = 2100, 305, 65
    height = 160 + sum(panel_height(p[3]) for p in panels) + 100
    canvas = Canvas(width, height)
    canvas.text(45, 28, title, 36)
    canvas.text(45, 84, subtitle, 23, GREY)
    y0 = 150
    for heading, start, end, lanes, note in panels:
        canvas.text(left, y0, heading, 26)
        top, plotw = y0 + 43, width - left - right
        x = lambda t: left + (t - start) / (end - start) * plotw
        for i in range(9):
            t = start + (end - start) * i / 8
            xx = x(t)
            canvas.line([(xx, top), (xx, top + len(lanes) * 65 - 9)], "#e1e5e9", 1)
            # For late multi-solution cases, retain absolute ns, explicitly shown.
            label = f"{t:,.0f}" if end >= 100000 else f"{t:.0f}"
            canvas.text(xx, top + len(lanes) * 65 + 2, label, 20, GREY, "middle", True)
        for row, item in enumerate(lanes):
            y = top + row * 65
            canvas.text(left - 18, y + 20, item["label"], 23, anchor="right", mono=True)
            canvas.line([(left, y + 54), (width - right, y + 54)], "#edf0f3", 1)
            data = timeline(item, start, end)
            for index, (t, value) in enumerate(data):
                nt = data[index + 1][0] if index + 1 < len(data) else end
                x1, x2 = x(t), x(nt)
                if item["width"] == 1:
                    level = y + (9 if value == "1" else 40)
                    if index and data[index - 1][1] != value:
                        old = y + (9 if data[index - 1][1] == "1" else 40)
                        canvas.line([(x1, old), (x1, level)], item["color"], 3)
                    canvas.line([(x1, level), (x2, level)], item["color"], 3)
                else:
                    bevel = min(6, (x2 - x1) / 5)
                    points = [(x1, y + 12), (x1 + bevel, y + 24), (x1, y + 36), (x2 - bevel, y + 36), (x2, y + 24), (x2 - bevel, y + 12)]
                    canvas.polygon(points, "#f5f7f9", item["color"])
                    text = item["formatter"](value)
                    font = ImageFont.truetype(MONO, 22)
                    required = canvas.draw.textlength(text, font=font) + 15
                    if x2 - x1 >= required:
                        canvas.text((x1 + x2) / 2, y + 15, text, 22, anchor="middle", mono=True)
        axis_y = top + len(lanes) * 65
        canvas.text(width - right, axis_y + 29, "实际仿真时间 / ns", 21, GREY, "right")
        canvas.text(left, axis_y + 29, note, 21, GREY)
        y0 += panel_height(lanes)
    canvas.text(45, height - 69, footer, 22, GREY)
    canvas.text(45, height - 37, "依据 2026-10-12 Quartus 功能仿真原始 VCD 重绘；不是 Quartus 原始界面截图。总线仅标注可辨认的稳定区间。", 21, GREY)
    canvas.save(stem)
    print(f"{stem}: {OUT / (stem + '.png')}")


def event_summary(vcd, signals):
    return {signal: vcd.rises(signal) for signal in signals}


def main():
    game, score, keypad, piece, layout, multi, tick, buzzer = [Vcd(f) for f in (
        "game_ctrl.vcd", "score_ctrl.vcd", "keypad_ctrl.vcd", "piece_core.vcd",
        "layout_loader.vcd", "multisolution_level1.vcd", "tick_gen.vcd", "buzzer_ctrl.vcd")]
    render("wave_game_current", "状态机、三级游戏时间与完成转移", "PRE 为 5 秒目标预览；ce_1s_i 使用加速激励，横轴不是实体游戏秒数。", [
        ("三级连续通关", 20, 460, [lane(game,"key_valid_i"), lane(game,"ce_1s_i"), lane(game,"level_complete_i",color=GREEN), lane(game,"state_o",3,formatter=lambda s:STATE.get(s,s)), lane(game,"level_o",2), bcd(game,"time","time / s")], "观察点：175/295/415 ns 装载 30/40/50；435 ns 已进入 WIN。")], "数据来源：simulation/results/game_ctrl.vcd；状态编码按当前 RTL 解释。")
    render("wave_score_current", "有效操作、时间扣分与重新开始", "步数和分数由两位 BCD 合并显示；全部取自实际结果文件。", [
        ("同周期操作与秒脉冲累计扣 2 分", 20, 150, [lane(score,"move_accepted_i"),lane(score,"ce_1s_i"),lane(score,"level_complete_i",color=GREEN),lane(score,"restart_i",color=RED),bcd(score,"steps","steps / count"),bcd(score,"score","score / points")], "稳定值：60 ns=98；80 ns=97；100 ns=95；140 ns 恢复 00 步/99 分。")], "数据来源：simulation/results/score_ctrl.vcd；关卡完成周期抑制计时扣分。")
    render("wave_keypad_current", "矩阵键盘扫描、消抖及单次按键事件", "扫描激励已加速；异步行输入经两级同步与 5 帧稳定判定。", [
        ("两个独立的按下／释放过程", 0, 4700, [lane(keypad,"kb_row_i",4,formatter=hexa),lane(keypad,"kb_col_o",4,formatter=hexa),lane(keypad,"ce_scan_i"),lane(keypad,"key_valid_o",color=GREEN),lane(keypad,"key_code_o",4)], "key_valid_o 实际上升沿：1210 ns、4330 ns；两次均译码为键 7。")], "数据来源：simulation/results/keypad_ctrl.vcd；窄事件脉冲忠实保留原始宽度。")
    render("wave_piece_current", "拼片动作接受、错误确认与绿色转黄色", "动作合法性逐像素检查；确认另经串行兼容解集合筛选。", [
        ("(a) 旋转、确认错误、移动与碰撞", 0, 7800, [lane(piece,"key_valid_i"),lane(piece,"key_code_i",4,formatter=lambda s:KEY.get(s,dec(s))),lane(piece,"move_accepted_o",color=GREEN),lane(piece,"wrong_confirm_o",color=RED),lane(piece,"selected_digit_o",4)], "合法动作接受：1570/6730 ns；拒绝的边界／碰撞请求不产生接受脉冲。"),
        ("(b) 目标位确认后的颜色通道", 9100, 10200, [lane(piece,"key_valid_i"),lane(piece,"lock_accepted_o",color=GREEN),lane(piece,"scan_row_i",3),lane(piece,"red_row_o",8,formatter=hexa,color=RED),lane(piece,"green_row_o",8,formatter=hexa,color=GREEN)], "同一目标行：确认前 R/G=00/04；锁定后 R/G=04/04，表示黄色。")], "数据来源：simulation/results/piece_core.vcd；颜色由红、绿通道组合解释。")
    render("wave_layout_current", "随机初始布局、朝向与第三级图案选择", "每次进入 PREVIEW 锁存一次选择；退出预览后保持选择。", [
        ("PRE=目标预览，PLAY=游戏", 20, 490, [lane(layout,"state_i",3,formatter=lambda s:STATE.get(s,s)),lane(layout,"level_i",2),lane(layout,"layout_digit_o",4),lane(layout,"pattern_digit_o",4),lane(layout,"orientation_o",8,formatter=hexa),lane(layout,"layout_o",24,formatter=hexa)], "三级观察：315/415/455 ns 的图案为 2/2/1，布局为 1/4/2。")], "数据来源：simulation/results/layout_loader.vcd；所有初始朝向向量均由原始结果读取。")
    manifest = json.loads((ROOT/"simulation/multisolution/expected_multisolution.json").read_text(encoding="utf-8"))
    legal = next(t for t in manifest["tests"] if t["label"]=="level1 solution 1 lock order 0-1-2")
    wrong = next(t for t in manifest["tests"] if t["label"]=="level1 mutually incompatible partial locks")
    def confirmation_events(case):
        out=[]
        for p in case["pulses"]:
            if p["signal"] in ("lock_accepted_o","wrong_confirm_o") and p["count"]==1:
                rises=[t for t in multi.rises(p["signal"]) if p["startNs"]<=t<=p["endNs"]]
                assert len(rises)==1
                sampled=p["startNs"]+5
                out.append((sampled,rises[0],rises[0]-sampled,p["signal"]))
        return out
    legal_events, wrong_events = confirmation_events(legal), confirmation_events(wrong)
    render("wave_multisolution_current", "完整多解确认：接受合法铺法，拒绝不兼容前缀", "真实 50 MHz；确认结果为单周期 20 ns 事件。候选匹配的是几何铺法集合。", [
        ("(a) 第一关完整合法解，锁定顺序 P1→P2→P3", legal["startNs"], legal["endNs"], [lane(multi,"key_valid_i"),lane(multi,"key_code_i",4,formatter=lambda s:KEY.get(s,dec(s))),lane(multi,"selected_digit_o",4),lane(multi,"lock_accepted_o",color=GREEN),lane(multi,"wrong_confirm_o",color=RED),lane(multi,"level_complete_o",color=GREEN)], "三次锁定事件："+" / ".join(f"{e[1]:.0f}" for e in legal_events)+" ns；所有确认均合法。"),
        ("(b) 先接受首片，再拒绝与已锁定前缀不兼容的候选", wrong["startNs"], wrong["endNs"], [lane(multi,"key_valid_i"),lane(multi,"key_code_i",4,formatter=lambda s:KEY.get(s,dec(s))),lane(multi,"lock_accepted_o",color=GREEN),lane(multi,"wrong_confirm_o",color=RED),lane(multi,"level_complete_o",color=GREEN)], "第二次确认采样→错误事件："+f"{wrong_events[-1][0]:.0f}→{wrong_events[-1][1]:.0f} ns，延迟 {wrong_events[-1][2]:.0f} ns。")], "数据来源：simulation/results/multisolution_level1.vcd；用例标识与预期清单对应。")
    render("wave_tick_current", "共享定时器：异步复位与重新启动相位", "波形来自缩小参数测试；G_CLK_HZ=4000/4001，测试时钟上升沿间距为 20 ns。", [
        ("非时钟沿复位：15123 ns 拉低，15128 ns 释放", 14980, 15360, [lane(tick,"clk_i"),lane(tick,"reset_n_i",color=RED),lane(tick,"ce500_4000_o"),lane(tick,"ce1ms_4000_o",color=GREEN),lane(tick,"ce500_4001_o"),lane(tick,"ce1ms_4001_o",color=GREEN)], "释放后首次 ce500=15150 ns、ce1ms=15190 ns；两参数具有相同短周期取整值。")], "数据来源：simulation/results/tick_gen.vcd；主工程仍为 50 MHz，不代表完整实体 1 秒。")
    render("wave_buzzer_current", "蜂鸣器功能仿真：移动音与锁定音", "包装层 G_CLK_HZ=12 kHz，用 20 ns 激励周期加速检查；下方是实际仿真 ns。", [
        ("(a) 移动事件与起始音调", 0, 1500, [lane(buzzer,"move_accepted_i"),lane(buzzer,"buzzer_o",color=GREEN)], "实际输出上升沿周期 240 ns，对应 12 kHz 参数下的移动音分频关系。"),
        ("(b) 锁定事件与起始音调", 9900, 11400, [lane(buzzer,"lock_accepted_i"),lane(buzzer,"buzzer_o",color=GREEN)], "实际输出上升沿周期 160 ns；硬件 50 MHz 映射下移动/锁定音为 1.0/1.5 kHz。")], "数据来源：simulation/results/buzzer_ctrl.vcd；缩放仿真 ns 不直接解释为实体音调周期。")
    print(json.dumps({"piece_events_ns":event_summary(piece,["move_accepted_o","lock_accepted_o","wrong_confirm_o"]),"multisolution_legal_confirmation":legal_events,"multisolution_incompatible_confirmation":wrong_events,"tick_first_events_after_reset_ns":{s:next(t for t in tick.rises(s) if t>15128) for s in ["ce500_4000_o","ce1ms_4000_o","ce500_4001_o","ce1ms_4001_o"]}},ensure_ascii=False,indent=2))


if __name__ == "__main__":
    main()
