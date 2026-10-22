#!/usr/bin/env python3
"""Compose authentic screenshot crops and VCD-bounded explanatory labels.

No pixels, traces, time origins, RTL or original figure macros are modified.
The overview retains the Name column. Each detail uses original time-ruler
and signal-row strips at a common horizontal scale, in original row order;
vector signal labels are placed outside the image area.
"""
from pathlib import Path
import hashlib
import json

ROOT = Path(__file__).resolve().parents[2]

PREAMBLE = r'''
% Generated locally from retained Quartus PNGs and checked VCD evidence.
\tikzset{clean wave letter/.style={circle,draw=black,fill=white,
  inner sep=1.2pt,font=\sffamily\bfseries\fontsize{8.5pt}{10pt}\selectfont,text=black}}
\newlength{\PaperLabelWidth}
\newlength{\PaperPlotWidth}
% Source-image pixels at 96 dpi: 1 pixel = 0.75 PostScript bp.
\newcommand{\PaperWaveCrop}[8]{%
  \begingroup
  \pgfmathsetmacro{\PWLeft}{0.75*(#4)}%
  \pgfmathsetmacro{\PWBottom}{0.75*(#3-#7)}%
  \pgfmathsetmacro{\PWRight}{0.75*(#2-#6)}%
  \pgfmathsetmacro{\PWTop}{0.75*(#5)}%
  \includegraphics[width=#8,trim=\PWLeft bp \PWBottom bp \PWRight bp \PWTop bp,clip]{#1}%
  \endgroup}
% title, PNG, source W/H, left/right, original row strips
\newcommand{\PaperWaveZoom}[7]{%
  \begin{minipage}[t]{0.485\linewidth}
  \parbox[t][27pt][t]{\linewidth}{\raggedright\sffamily\bfseries\fontsize{9.5pt}{12pt}\selectfont #1}\par
  \def\PFile{#2}\def\PWidth{#3}\def\PHeight{#4}\def\PLeft{#5}\def\PRight{#6}%
  \setlength{\PaperLabelWidth}{0.35\linewidth}%
  \setlength{\PaperPlotWidth}{\dimexpr\linewidth-\PaperLabelWidth\relax}%
  \renewcommand{\arraystretch}{1}\setlength{\tabcolsep}{0pt}\setlength{\extrarowheight}{1pt}%
  \begin{tabular}{@{}>{\raggedright\arraybackslash}m{\PaperLabelWidth}m{\PaperPlotWidth}@{}}
  #7
  \end{tabular}
  \end{minipage}}
\newcommand{\PaperWaveRow}[3]{%
  {\ttfamily\fontsize{8.5pt}{10.5pt}\selectfont #1} &
  \PaperWaveCrop{\PFile}{\PWidth}{\PHeight}{\PLeft}{#2}{\PRight}{#3}{\PaperPlotWidth}\\}
\newcommand{\PaperWaveZoomWide}[7]{%
  \begin{minipage}[t]{0.98\linewidth}
  \parbox[t][17pt][t]{\linewidth}{\raggedright\sffamily\bfseries\fontsize{9.5pt}{12pt}\selectfont #1}\par
  \def\PFile{#2}\def\PWidth{#3}\def\PHeight{#4}\def\PLeft{#5}\def\PRight{#6}%
  \setlength{\PaperLabelWidth}{0.25\linewidth}%
  \setlength{\PaperPlotWidth}{\dimexpr\linewidth-\PaperLabelWidth\relax}%
  \renewcommand{\arraystretch}{1}\setlength{\tabcolsep}{0pt}\setlength{\extrarowheight}{1pt}%
  \begin{tabular}{@{}>{\raggedright\arraybackslash}m{\PaperLabelWidth}m{\PaperPlotWidth}@{}}
  #7
  \end{tabular}
  \end{minipage}}
\newcommand{\PaperWaveGuide}[1]{%
  \par\vspace{5pt}\noindent\begin{minipage}{0.98\linewidth}
  \fontsize{9.5pt}{13pt}\selectfont\raggedright #1\par
  \end{minipage}}
\newcommand{\PaperRGKey}{%
  \par\vspace{3pt}\noindent\centering
  \begin{tikzpicture}[baseline=(current bounding box.center)]
  \node[draw=black!50,fill=PuzzleGreen,minimum width=9pt,minimum height=9pt,inner sep=0pt] at (0,0) {};
  \node[anchor=west,font=\fontsize{9pt}{12pt}\selectfont] at (0.22,0) {绿色：$(R,G)=(0,1)$};
  \node[draw=black!50,fill=PuzzleYellow,minimum width=9pt,minimum height=9pt,inner sep=0pt] at (4.8,0) {};
  \node[anchor=west,font=\fontsize{9pt}{12pt}\selectfont] at (5.02,0) {黄色：$(R,G)=(1,1)$};
  \end{tikzpicture}\par}
'''


SPECS = {
    'game': {
        'macro': 'PaperGameWave',
        'overview': '（a）六状态、关卡与倒计时的全景',
        'marks': [("A", 1421, 1414, 493, 1430, 604), ("B", 1979, 1973, 493, 1987, 578)],
        'zooms': [('（b）170 ns：进入 PLAY 并装载 30', [1268,1615], ['state_o','time_tens_o','time_ones_o']),
                  ('（c）430 ns：第三级完成并进入 WIN', [1700,2044], ['level_complete_i','state_o','level_o'])],
        'guide': r'''\textbf{A（170 ns）}：状态$010\to011$，BCD时间由01装载为30。
\textbf{B（430 ns）}：状态$011\to100$，第三级完成。
\par\textbf{图示}：$000$自检、$001$待机、$010$预览、$011$游戏、$100$胜利、$101$失败。
时间十位/个位各为4位BCD，例如$(0011,0000)_2\Rightarrow30$。
\par\textbf{参数}：输入50 MHz，\texttt{G\_CLK\_HZ}=1，每20 ns为一逻辑秒。
局部（b）（c）保留原始时间轴及所选信号行；左侧短名省略端口后缀。''',
    },
    'score': {
        'macro': 'PaperScoreWave',
        'overview': '（a）动作、秒使能、完成与重启的全景',
        'marks': [("A",1597,1589,521,1609,606),("B",1853,1844,492,1864,606)],
        'zooms': [('（b）关键输入：动作、秒使能与重启', [1450,1960], ['move_accepted_i','ce_1s_i','restart_i']),
                  ('（c）输出读数：步数与得分（同一时间窗）', [1450,1960], ['steps_ones_o','score_tens_o','score_ones_o'])],
        'guide': r'''\textbf{A（90 ns）}：01步/97分变为02步/95分；动作和秒使能各扣1分。
\textbf{B（130 ns）}：\texttt{restart}有效，恢复00步/99分。
\par\textbf{图示}：（b）为关键输入，（c）为同一时间窗的输出；数值按十位、个位BCD组合解码，步数十位恒为0。
输入50 MHz，秒使能由激励给出。两局部均来自同一原图，保留原时间轴与所选信号行。''',
    },
    'piece': {
        'macro': 'PaperPieceWave',
        'overview': '（a）多个独立拼片测试场景的全景',
        'marks': [("A",1226,1218,423,1236,448),("B",1330,1322,480,1340,505),("C",2448,2440,451,2461,477)],
        'zooms': [('（b）旋转提交与错误确认', [1136,1507], ['move_accepted_o','wrong_confirm_o']),
                  ('（c）9770 ns：正确锁定（独立场景）', [2178,2557], ['lock_accepted_o','red_row_o','green_row_o'])],
        'guide': r'''\textbf{A（1570 ns）}：旋转检查通过，输出动作接受脉冲。
\textbf{B（2270 ns）}：错误确认输出独立事件。
\textbf{C（9770 ns）}：另一独立重载场景正确锁定，扫描行2的$R/G$由$00/04$变为$04/04$（十六进制）。
\par\textbf{图示}：三个事件的接受/错误脉冲各为20 ns；C只锁定一片，未完成整关。
局部来自同一原始截图的不同时间窗，信号行按原顺序选取。50 MHz关系由原VCD验证。
\PaperRGKey''',
    },
    'multisolution': {
        'macro': 'PaperMultiWave',
        'overview': '（a）第一关首个合法用例的三次锁定',
        'marks': [("A",1266,1259,464,1278,490),("B",1561,1554,464,1573,490),("C",1856,1849,464,1874,546)],
        'zooms': [('（b）1010 ns：第1片成功锁定', [1076,1527], ['lock_accepted_o','wrong_confirm_o','level_complete_o']),
                  ('（c）3490 ns：第3片锁定与完成', [1678,2040], ['lock_accepted_o','wrong_confirm_o','level_complete_o'])],
        'guide': r'''\textbf{A/B/C}分别对应1010、2250、3490 ns的三次锁定。
3490 ns时锁定接受与完成标志同时有效；3510 ns后锁定脉冲回0，完成标志仍保持1。
\par\textbf{图示}：\texttt{lock\_accepted}为20 ns脉冲，\texttt{level\_complete}为保持标志；
第三次锁定时片号仍为$0011_2=3$。输入50 MHz；局部保留同一原图的原时间轴和所选信号行。''',
    },
    'preview': {
        'macro': 'PaperPreviewWave',
        'overview': '（a）完整预览区间与进入 PLAY 的全景',
        'marks': [("A",1138.25,1131,435,1146,549),("B",1642.25,1634,435,1650,549)],
        'interval': [1138.25,1642.25,'500拍 / 5个逻辑秒'],
        'zooms': [('（b）预览入口与第一逻辑秒：BCD十位、个位', [1085,1370], ['time_tens_o','time_ones_o']),
                  ('（c）预览结束并装载 30：BCD十位、个位', [1466,1726], ['time_tens_o','time_ones_o'])],
        'guide': r'''\textbf{A（1990 ns）}：进入PREVIEW并装载05。
\textbf{B（11990 ns）}：进入PLAY并装载30。两者间隔10000 ns，即500个50 MHz输入时钟。
\par\textbf{计时换算示意}：$05\to04\to03\to02\to01\to\mathrm{PLAY}:30$，
每个预览计数间隔100拍，共5个逻辑秒。\texttt{G\_CLK\_HZ}=100。
\par\textbf{读图}：全景中$010$为PREVIEW、$011$为PLAY；局部保留原时间轴及BCD时间行。
此为缩参数功能验证，不是实物5秒测量。''',
    },
}


def escape(s):
    return s.replace('_', r'\_')


def main():
    evidence_path = ROOT/'mac_work/data/wave_annotation_evidence.json'
    evidence = json.loads(evidence_path.read_text(encoding='utf-8'))
    source_root = Path(evidence['sourceRoot'])
    parts = [PREAMBLE]
    layout = {}
    for name, spec in SPECS.items():
        g = evidence['groups'][name]
        for kind in ('image','vcd','projection'):
            item = g[kind]
            relative = Path(item['path']).relative_to(source_root)
            actual = ROOT/relative
            assert hashlib.sha256(actual.read_bytes()).hexdigest().upper() == item['sha256']
        assert g['projection']['result'] == 'PASS'
        ow, oh = g['image']['sizePx']
        image = f'quartus_2026-10-18/{name}.png'
        crop = g['existingMacroCropPx']
        marks = '\n'.join(r'\cleanWaveEvent'+''.join('{'+str(v)+'}' for v in event) for event in spec['marks'])
        if 'interval' in spec:
            marks += '\n'+r'\cleanWaveInterval'+''.join('{'+str(v)+'}' for v in spec['interval'])
        out = [rf'\newcommand{{\{spec["macro"]}}}{{%',
               r'\noindent{\sffamily\bfseries\fontsize{9.5pt}{12pt}\selectfont '+spec['overview']+r'\par}',
               r'\cleanWavePanel'+''.join('{'+str(x)+'}' for x in [image,ow,oh,*crop])+r'{%'+'\n'+marks+r'}{}',
               r'\par\vspace{-22pt}\noindent']
        zmeta = []
        for index,(title, xs, signals) in enumerate(spec['zooms']):
            bands = g['sourceRowsYRangePx']
            # Keep only the major time-ruler strip, not the cursor-value row.
            axis = [205,243] if name == 'piece' else [216,250]
            rows = [r'\PaperWaveRow{原时间轴}'+''.join('{'+str(v)+'}' for v in axis)]
            for signal in signals:
                short = signal[:-2] if signal.endswith(('_i','_o')) else signal
                rows.append(r'\PaperWaveRow{'+escape(short)+'}'+''.join('{'+str(v)+'}' for v in bands[signal]))
            assert all(0 <= x <= ow for x in xs) and xs[0] < xs[1]
            out.append(r'\PaperWaveZoomWide'+''.join('{'+str(v)+'}' for v in [title,image,ow,oh,*xs])+r'{%'+'\n'+'\n'.join(rows)+'}')
            if index == 0:
                out.append(r'\par\vspace{5pt}\noindent')
            zmeta.append({'title':title,'sourceXRangePx':xs,'timeAxisYRangePx':axis,'signals':{s:bands[s] for s in signals}})
        out += [r'\PaperWaveGuide{'+spec['guide']+'}', '}']
        parts.append('\n'.join(out))
        layout[name] = {'image':g['image'],'overviewCropPx':crop,'detailPanels':zmeta,'annotationEvents':spec['marks']}
    (ROOT/'mac_work/latex/annotated_wave_figures.tex').write_text('\n\n'.join(parts)+'\n', encoding='utf-8', newline='\n')
    (ROOT/'mac_work/data/wave_panel_layout.json').write_text(json.dumps({
        'sourceEvidenceSha256':hashlib.sha256(evidence_path.read_bytes()).hexdigest(),
        'rawImagesModified':False,'signalsRedrawn':False,'detailStripReassemblyDisclosed':True,
        'groups':layout},ensure_ascii=False,indent=2)+'\n', encoding='utf-8', newline='\n')
    print('PASS: 5 original screenshots; 10 local-detail panels; all source image/VCD/projection hashes match.')


if __name__ == '__main__':
    main()
