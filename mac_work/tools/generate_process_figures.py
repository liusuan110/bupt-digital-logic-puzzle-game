#!/usr/bin/env python3
"""Generate vector TikZ process figures from validated, unchanged replay JSON.

This renders source-rule replay data. It does not execute RTL, emulate the
complete board, or infer wall-clock timing. The separate replay verifier must
be run before this renderer in the report build workflow.
"""

from __future__ import annotations

import argparse
import hashlib
import json
from pathlib import Path


DEMO_IDS = ("level1", "level2", "level3_rectangle", "level3_cross")
TITLES = {
    "level1": "第一关：三块拼片拼成实心矩形",
    "level2": "第二关：四块拼片拼成空心方框",
    "level3_rectangle": "第三关 A：四块拼片拼成长矩形",
    "level3_cross": "第三关 B：四块拼片拼成紧凑十字",
}
MOVES = {"up", "down", "left", "right"}
VALID_KEYS = {0, 2, 4, 5, 6, 8, 9}


def cells_from_rows(rows: list[int]) -> set[tuple[int, int]]:
    assert len(rows) == 8
    return {(x, y) for y, row in enumerate(rows) for x in range(8) if row >> x & 1}


def validate_display(data: dict) -> None:
    """Reject missing, overlapping, inconsistent, or out-of-board artwork."""
    target = {tuple(c) for c in data["target"]}
    assert len(target) == 12
    frames = data["frames"]
    assert frames[0]["frameIndex"] == 0
    assert not frames[0]["lockedPieceIndices"]
    assert frames[0]["selectedPieceIndex"] is None
    operations = 0
    for index, frame in enumerate(frames):
        assert frame["frameIndex"] == index
        if index:
            assert frame["keyCode"] in VALID_KEYS
            operations += frame["keyCode"] in {0, 2, 4, 6, 8}
        assert frame["acceptedOperationSteps"] == operations
        occupied: set[tuple[int, int]] = set()
        red: set[tuple[int, int]] = set()
        green: set[tuple[int, int]] = set()
        for piece in frame["pieces"]:
            cells = {tuple(c) for c in piece["cells"]}
            assert all(0 <= x < 8 and 0 <= y < 8 for x, y in cells)
            assert not occupied.intersection(cells)
            occupied.update(cells)
            assert piece["selected"] == (piece["pieceIndex"] == frame["selectedPieceIndex"])
            assert piece["locked"] == (piece["pieceIndex"] in frame["lockedPieceIndices"])
            if piece["locked"]:
                red.update(cells)
                green.update(cells)
            elif piece["selected"]:
                green.update(cells)
            else:
                red.update(cells)
        assert len(occupied) == 12
        assert red == cells_from_rows(frame["matrix"]["redRowsByY"])
        assert green == cells_from_rows(frame["matrix"]["greenRowsByY"])
        assert target == cells_from_rows(frame["matrix"]["targetRowsByY"])
    preview = data["previewFrame"]
    assert preview["state"] == "PREVIEW"
    assert cells_from_rows(preview["matrix"]["redRowsByY"]) == target
    assert not cells_from_rows(preview["matrix"]["greenRowsByY"])
    assert frames[-1]["levelComplete"]
    assert {tuple(c) for p in frames[-1]["pieces"] for c in p["cells"]} == target
    assert len(frames) - 1 == data["totalKeys"]
    assert operations == data["totalAcceptedOperations"]


def select_keyframes(data: dict) -> list[tuple[dict, str]]:
    """Select twelve monotonically ordered snapshots of one exact path."""
    frames = data["frames"]
    first_select = next(f for f in frames if f["action"] == "select")
    first_move = next(f for f in frames if f["action"] in MOVES)
    first_rotation = next(f for f in frames if f["action"] == "rotate")
    all_placed = [f for f in frames if f["action"] in MOVES | {"rotate"}][-1]
    locks = [f for f in frames if f["action"] == "confirm"]
    before_confirm = frames[locks[0]["frameIndex"] - 1]
    assert before_confirm["action"] == "select"
    pieces = len(frames[0]["pieces"])
    assert pieces in {3, 4}
    middle_candidates = [
        f for f in frames
        if f["action"] in MOVES
        and first_rotation["frameIndex"] < f["frameIndex"] < all_placed["frameIndex"]
    ]
    fractions = (0.5, 0.75) if pieces == 3 else (0.5,)
    middle = []
    for fraction in fractions:
        chosen = min(
            middle_candidates,
            key=lambda f: abs(f["acceptedOperationSteps"] - data["totalAcceptedOperations"] * fraction),
        )
        middle.append(chosen)
        middle_candidates.remove(chosen)
    selected = [
        (data["previewFrame"], "目标预览"),
        (frames[0], "全红初态"),
        (first_select, f"选中拼片{first_select['selectedPieceIndex'] + 1}"),
        (first_move, "首次平移"),
        (first_rotation, "首次旋转"),
    ]
    for i, frame in enumerate(sorted(middle, key=lambda f: f["frameIndex"])):
        selected.append((frame, "中段平移" if i == 0 else "继续调整"))
    selected.extend([
        (all_placed, "全部就位，尚未确认"),
        (before_confirm, f"选中拼片{before_confirm['selectedPieceIndex'] + 1}待确认"),
    ])
    for frame in locks:
        title = f"拼片{frame['pieceIndex'] + 1}已锁定"
        if frame["levelComplete"]:
            title = "全锁完成（提交边沿）"
        selected.append((frame, title))
    assert len(selected) == 12
    indices = [f["frameIndex"] for f, _ in selected]
    assert indices == sorted(set(indices))
    return selected


def render_board(frame: dict) -> str:
    lines = [r"\begin{tikzpicture}[x=0.365cm,y=-0.365cm]"]
    lines.append(r"  \fill[white] (0,0) rectangle (8,8);")
    if frame["action"] == "preview_target":
        for x, y in sorted(cells_from_rows(frame["matrix"]["redRowsByY"]), key=lambda c: (c[1], c[0])):
            lines.append(rf"  \fill[PuzzleRed] ({x},{y}) rectangle ++(1,1);")
    else:
        for piece in frame["pieces"]:
            color = "PuzzleYellow" if piece["locked"] else ("PuzzleGreen" if piece["selected"] else "PuzzleRed")
            for x, y in piece["cells"]:
                lines.append(rf"  \fill[{color}] ({x},{y}) rectangle ++(1,1);")
    lines.extend([
        r"  \foreach \n in {0,...,8} {%",
        r"    \draw[black!42,line width=0.22pt] (\n,0) -- (\n,8);",
        r"    \draw[black!42,line width=0.22pt] (0,\n) -- (8,\n);",
        r"  }",
        r"  \draw[black!65,line width=0.45pt] (0,0) rectangle (8,8);",
    ])
    # A number on the first occupied cell identifies pieces even when red cells
    # touch. These are explicitly diagram labels, not actual matrix characters.
    for piece in frame["pieces"]:
        x, y = min(piece["cells"], key=lambda c: (c[1], c[0]))
        text_color = "black!90" if piece["locked"] else "white"
        lines.append(
            rf"  \node[text={text_color},font=\sffamily\bfseries\fontsize{{8pt}}{{9.5pt}}\selectfont,inner sep=0pt]"
            rf" at ({x + 0.5},{y + 0.5}) {{{piece['pieceIndex'] + 1}}};"
        )
    lines.extend([
        r"  \foreach \n in {0,7} {%",
        r"    \node[font=\sffamily\fontsize{8pt}{9.5pt}\selectfont,inner sep=0pt] at ({\n+0.5},-0.45) {\n};",
        r"    \node[font=\sffamily\fontsize{8pt}{9.5pt}\selectfont,inner sep=0pt] at (-0.45,{\n+0.5}) {\n};",
        r"  }",
        r"  \node[font=\sffamily\fontsize{8pt}{9.5pt}\selectfont,inner sep=0pt] at (8.35,-0.45) {$x$};",
        r"  \node[font=\sffamily\fontsize{8pt}{9.5pt}\selectfont,inner sep=0pt] at (-0.45,8.35) {$y$};",
        r"\end{tikzpicture}",
    ])
    return "\n".join(lines)


def render_panel(frame: dict, title: str, index: int) -> str:
    if frame["frameIndex"] < 0:
        detail = r"PREVIEW：红色目标"
    elif frame["frameIndex"] == 0:
        detail = r"PLAY：0次有效动作"
    else:
        detail = rf"第{frame['frameIndex']}键：{frame['keyCode']}；本段{frame['acceptedOperationSteps']}次"
    return "\n".join([
        r"\begin{minipage}[t]{0.243\textwidth}",
        r"\centering",
        render_board(frame),
        r"\par\vspace{0.05em}",
        rf"{{\fontsize{{9pt}}{{11pt}}\selectfont\bfseries ({chr(97 + index)}) {title}\par}}",
        rf"{{\fontsize{{8.5pt}}{{10.5pt}}\selectfont {detail}\par}}",
        r"\end{minipage}",
    ])


def render_keys(data: dict) -> str:
    keys = [f["keyCode"] for f in data["frames"][1:]]
    lines = [
        r"\noindent{\small\bfseries 完整按键序列（从本例 PLAY 初态开始）}\par\vspace{0.15em}",
        r"\begingroup\fontsize{9pt}{12pt}\selectfont",
        r"\renewcommand{\arraystretch}{1.08}\setlength{\tabcolsep}{5pt}",
        r"\noindent\begin{tabularx}{\textwidth}{@{}rX@{}}",
        r"\toprule 按键序号 & 依次输入的译码键（每5键分组）\\\midrule",
    ]
    for start in range(0, len(keys), 20):
        part = keys[start:start + 20]
        groups = [r"\,".join(str(k) for k in part[g:g + 5]) for g in range(0, len(part), 5)]
        key_tex = r"\quad".join(groups)
        lines.append(rf"{start + 1}--{start + len(part)} & \texttt{{{key_tex}}}\\")
    lines.extend([
        r"\bottomrule\end{tabularx}\endgroup",
        r"\par\vspace{0.3em}\noindent{\footnotesize 译码约定：5选择，2/8上/下，4/6左/右，0顺时针旋转，9确认。表内保留所有重复选择与往返动作；不含开始键7、预览等待和按键间等待。}\par",
    ])
    return "\n".join(lines)


def render_demo(data: dict) -> str:
    ident = data["id"]
    if data["level"] == 1:
        next_state = r"随后整机进入第二关 \texttt{PREVIEW}。"
    elif data["level"] == 2:
        next_state = r"随后整机进入第三关 \texttt{PREVIEW}。"
    else:
        next_state = r"随后整机进入 \texttt{WIN}，由顶层显示胜利图案。"
    lines = [
        rf"\subsubsection{{{TITLES[ident]}}}",
        rf"独立固定本图案 ROM 第{data['layoutIndex']}项；本例包含{data['totalAcceptedOperations']}次有效平移/旋转、{data['totalKeys']}次按键。图中动作数仅统计本段回放，实际游戏的跨关累计步数不在此重置。",
        r"\begin{figure}[H]\centering",
    ]
    keyframes = select_keyframes(data)
    for row in range(3):
        for col in range(4):
            i = row * 4 + col
            frame, title = keyframes[i]
            lines.append(render_panel(frame, title, i))
            if col != 3:
                lines.append(r"\hfill")
        lines.append(r"\par\vspace{0.45em}" if row != 2 else r"\par")
    label = ident.replace("_", "-")
    lines.extend([
        rf"\caption{{{TITLES[ident]}的源码规则回放。关键帧按时间顺序排列；末帧是全部锁定刚提交的逻辑快照，不是稳定保留的板面状态。{next_state}}}",
        rf"\label{{fig:process-{label}}}",
        r"\end{figure}",
        render_keys(data),
    ])
    return "\n".join(lines)


def main() -> None:
    project = Path(__file__).resolve().parents[2]
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--replays", type=Path, default=project / "mac_work/data/legal_replays")
    parser.add_argument("--output", type=Path, default=project / "mac_work/latex/puzzle_process_figures.tex")
    args = parser.parse_args()
    datasets = []
    provenance = []
    for ident in DEMO_IDS:
        file = args.replays / f"{ident}.json"
        raw = file.read_bytes()
        data = json.loads(raw)
        assert data["id"] == ident
        validate_display(data)
        select_keyframes(data)
        datasets.append(data)
        provenance.append(f"% {file.name} SHA256 {hashlib.sha256(raw).hexdigest()}")
    lines = [
        "% Generated by mac_work/tools/generate_process_figures.py; do not edit by hand.",
        "% Data are source-rule replay states; no RTL simulation or board photograph claim.",
        *provenance,
        r"\providecolor{PuzzleRed}{HTML}{D32F2F}",
        r"\providecolor{PuzzleGreen}{HTML}{21864B}",
        r"\providecolor{PuzzleYellow}{HTML}{F2CC4D}",
        r"\subsection{拼图操作过程}",
        r"以下分别取四类目标的 ROM 第0项进行源码规则回放\cite{replay}。四例独立选定，不代表同一局自动换关时的随机序列；示例用于复现规则，未进行最少步优化。",
        r"每帧表示一次操作检查完成后的拼片状态，不是逐时钟 RTL 仿真、上板照片或新的硬件测量。按表逐次输入译码键，待前一操作完成后再输入下一键；未展示的中间状态由完整按键表补足。",
        r"预览用红色显示目标；游戏中红色为未选中、绿色为选中、黄色为已锁定。片号是便于区分拼片的图示标注，不是 LED 实际字符。各图左上为$(0,0)$，$x$向右、$y$向下。",
    ]
    for data in datasets:
        lines.append(r"\clearpage")
        lines.append(render_demo(data))
    lines.append(r"\clearpage")
    args.output.parent.mkdir(parents=True, exist_ok=True)
    args.output.write_text("\n\n".join(lines) + "\n", encoding="utf-8", newline="\n")
    print(args.output.resolve())
    for data in datasets:
        print(f"{data['id']}: 12 keyframes, {data['totalKeys']} keys, {data['totalAcceptedOperations']} accepted operations")


if __name__ == "__main__":
    main()
