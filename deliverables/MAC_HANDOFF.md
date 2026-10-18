# Mac 接手：课程文字收尾

交接日期：2026-10-19（Asia/Shanghai）。Windows 端工程与实测基线已冻结，用户已线下向老师演示。本次归档包含最终代码、POF、编译报告、重新运行的仿真、截图与正式方案；后续在 Mac 完成课程报告和答辩 PPT。

## 获取与核对

仓库：https://github.com/liusuan110/bupt-digital-logic-puzzle-game ，分支 `main`。已有本地仓库先确认没有未保存改动，再执行 `git pull --ff-only origin main`；没有副本则正常克隆。

在仓库根目录执行：

```sh
python3 tools/verify_handoff.py
```

该检查只读取文件，核对最终工程、正式方案、重新仿真及截图的哈希和 Git 收录情况。`.gitattributes` 禁止自动转换换行，保证 Mac 获取的证据与 Windows 原字节一致。已有克隆若报错，先检查是否有本地改动或编辑器转换了换行，保留个人工作后再处理，不直接覆盖。

## 已可使用的成果

| 材料 | 仓库路径 | 状态 |
| --- | --- | --- |
| 正式设计方案 | `output/pdf/题目4实际设计方案.pdf` | 20 页，已编译、逐页校阅，可提交；未代为外部提交 |
| 方案源码 | `deliverables/latex/actual_design_scheme.tex` | 与上述 PDF 配套，保留本次发布基线 |
| 最终事实 | `evidence/final_version_facts_2026-10-18.md` | 后续文字、表格、图示的统一依据 |
| 最终编译与上板 | `evidence/final_build_2026-10-12/`、`evidence/preview_display_fix_build_2026-10-12.json`、相应下载日志 | 已归档，当前无需重新编译或下载 |
| 新仿真结果 | `simulation/results/2026-10-18/`、`evidence/simulation_rerun_2026-10-18.json` | 全部通过，原始波形、摘要与实际日志齐全 |
| 五张核心波形 | `figures/quartus_2026-10-18/` | 原截图与来源说明；裁切及标注在下列 TeX 中 |
| 干净波形与标注 | `deliverables/latex/quartus_wave_figures_final.tex` | 复用此文件的宏，避免直接插入带菜单的原截图 |
| 黑白图稿 | `figures/system_architecture_current.*`、`state_machine_current.*`、`puzzle_game_program_flowchart.*`、`piece_operation_flowchart.*` | PNG、SVG、drawio 已齐全 |
| 原始要求 | `requirements/` | 课程说明、实验题目、板卡手册的原始 PDF 副本 |

正式方案 PDF SHA-256：`55E1960C98F8BA2DC8E81042CD9FAB0277F25677E94AD79CBCA5BFD721BA8737`。

硬件版本为 2026-10-12 14:25:18；1252/1270 LE，余 18；Fmax 51.95 MHz；50 MHz 主时钟。规范镜像 `puzzle_game.pof` 的 SHA-256 为 `AC82935AFC1C3D957AE3EA0A15F98C064D2A016B12A7FC8BDFAA82DE73933B01`。完整口径见事实表，不从旧截图或旧稿提取最终指标。

## 在 Mac 继续的顺序

1. 以 `deliverables/latex/final_lab_report.tex` 为写作起点。它仍是待同步稿，尚未完成：更新最终显示规则、独立游戏秒相位、同步扣分、资源及时序、最终镜像、三关检查和已完成的老师演示。引用新波形宏，清理旧指标和旧验收叙述。
2. 完成报告 PDF，逐页检查字体、波形、表格、引用及分页。波形只保留信号名、时间轴和波形，必要事件用独立标记；流程图黑白、少字、突出主线。
3. 依据定稿报告制作答辩 PPT，覆盖任务、结构、关键设计、仿真、上板结果及限制。`题目4上板验收答辩速查表.pdf` 是历史材料，不能替代 PPT。
4. 按原始课程要求核对文件命名与提交渠道，实际提交后补记时间、文件名和回执，再提交并推送新的文字成果。

老师演示已完成这一事实来自用户确认；未提供演示具体日期、教师评语、成绩或照片，写作时不补造这些细节。完整仿真覆盖范围和限制也按事实表表述，不能扩大为全整机穷举。

## LaTeX 与字体

继续使用 XeLaTeX。PDF 已嵌入字体，Mac 可直接阅读，不需要重新编译正式方案。

现有源码使用 Windows 字体 `SimSun`、`Microsoft YaHei`，报告另用 `Consolas`。在 Mac 开始修改报告时，先配置可用字体；可保留拥有合法使用权的同名字体，或在报告导言区将中文正文字体设为 `Songti SC`、无衬线设为 `PingFang SC`、中文等宽设为 `Songti SC`，英文等宽设为 `Menlo`，并用 `\IfFontExistsTF` 检查本机可用性。字体替换后须重新检查分页，原方案的 20 页不能直接作为新版页数。

安装完整 TeX 环境（需 ctex、fontspec、TikZ 等宏包）后，从 `deliverables/latex` 目录编译；图像路径按该目录解析：

```sh
mkdir -p ../../tmp/latex-mac
latexmk -xelatex -interaction=nonstopmode -halt-on-error \
  -outdir=../../tmp/latex-mac final_lab_report.tex
```

审核通过后再将报告 PDF 复制到 `output/pdf/`。若用 Codex 内置 LaTeX 预览，选择现有 `final_lab_report.tex` 为主文件并确认编译成功；同样检查字体是否可用。

`tools/update_final_diagrams.py`、`sync_current_word.py` 和 Quartus/PowerShell 仿真流程包含 Windows 环境依赖；现有图稿、结果及 PDF 已保存，后续文字工作直接复用，无需先移植这些工具。旧 Word、旧图和初步方案仅作过程记录；本轮不再运行旧文档生成器覆盖正式方案。
