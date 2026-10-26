# BUPT 数字逻辑课程设计：8×8 双色点阵拼图游戏

本仓库是北京邮电大学“数字电路与逻辑设计实验（下）”题目 4 的 Quartus II 工程，面向 MAX II EPM1270T144C5 实验板。玩家使用 4×4 矩阵键盘，在 8×8 红绿双色点阵上选择、移动、旋转和锁定拼图片。数码管在预览和游戏阶段显示倒计时、关卡，在胜负阶段显示累计步数和得分。

截至 2026-10-19，当前镜像已经完成下载和独立校验，用户已手工检查三关正常、符合要求，并已线下向老师完成实验演示。20页正式设计方案、24页课程报告、14页答辩PPT和独立完整工程包均已完成。必要仿真全部通过，真实波形已裁切标注，框图和流程图采用黑白简版。材料制作与核对在本机完成，外部提交另按实际情况记录。

## 最新报告与可编辑材料

2026-10-22已拉取Mac修订成果并在Windows本机继续优化，2026-10-23完成报告语言润色，2026-10-25按老师要求调整答辩为3–5分钟，2026-10-26丰富PPT视觉设计。当前报告为 **35页**，答辩PPT为 **7页主讲及4页隐藏备份**。最新源码和成品继续保存在 `mac_work/`，沿用原文件名。

- [课程实验报告 PDF](mac_work/output/题目4课程实验报告_Mac修订.pdf)：参考 [academic-humanizer](https://github.com/AIScientists-Dev/academic-humanizer) 精简重复表述、拆分长句并核对结论依据；全部数字、公式、引用、表格和原始提示词保持一致。保留四组完整过程、48个关键帧及全部按键表，五组真实波形和十个放大窗。
- [答辩 PPTX](mac_work/output/题目4答辩_Mac修订.pptx)：北邮蓝白版式，第3–6页用最终VHDL原文讲解状态优先级、动作提交、多解门控与秒相位重装，保留文件名、原行号及省略说明，代码可编辑。7页主讲按约4分10秒准备，4页备份在正常放映中隐藏。逐页备注含完整讲法与3分钟压缩版，另附[讲解提纲](mac_work/output/题目4答辩讲解提纲_3至5分钟.txt)及[代码摘录来源](mac_work/data/defense_code_excerpts.json)。
- [报告源码](mac_work/latex/final_lab_report.tex)、[跨平台报告构建](mac_work/tools/rebuild_report.py)、[Windows两项构建入口](mac_work/重新生成报告和PPT.ps1)及[Mac构建入口](mac_work/tools/rebuild_report.sh)。
- [波形证据](mac_work/data/wave_annotation_evidence.json)、[裁切坐标](mac_work/data/wave_panel_layout.json)、[最新发布清单](mac_work/local_release_2026-10-26_code.json)及[接手说明](本机接手说明.txt)。

原始工程、POF、VCD 和 Quartus 截图保持不变。原始课程成品仍保留在 `output/`；历次本机报告备份位于 `mac_work/history/`。

## 最终版本与功能

最终工程版本为 **2026-10-12 14:25:18 的精确预览计时／显示消隐修正版**，保留此前的完整多解确认、上下键和胜利笑脸修正。规范下载文件为 [puzzle_game.pof](puzzle_game.pof)，SHA-256：

    AC82935AFC1C3D957AE3EA0A15F98C064D2A016B12A7FC8BDFAA82DE73933B01

最终事实以 [版本事实表](evidence/final_version_facts_2026-10-18.md)、[最新构建清单](evidence/preview_display_fix_build_2026-10-12.json)、[编译摘要](evidence/final_compile_summary.md) 和 [归档编译报告](evidence/final_build_2026-10-12/) 为准。

- 50 MHz 单主时钟，模块均使用时钟使能更新；上电自检、待机、预览、游戏、胜利、失败六状态。
- 每次开始、重新开始和自动进入下一关时重新装载游戏秒相位，预览为完整 5 秒；三关限时为 30、40、50 秒。
- 拼图片循环选择、上下左右移动、顺时针 90° 旋转；逐像素边界和碰撞检查，非法移动保持原状态。
- 按 9 确认时，串行筛选与本次拼片及已锁定前缀兼容的完整目标解；兼容集合非空才锁定，对已选未锁定拼片的不兼容确认进入失败。
- 进入 PLAY 时无选中且拼片全红，首次按 5 选中第一块并显示绿色；锁定后红绿叠加为黄色。
- 8 位 LFSR 选择离线验证过的可解布局，初始方向与 ROM 项绑定；第一、二关各 8 种布局，第三关两种图案各 4 种布局。
- 成功平移或旋转计 1 步并扣 1 分；PLAY 中每个完整游戏秒再扣 1 分，最低 0 分。计步和计分保留在内部，结局统一显示。
- 成功移动、正确锁定、过关、胜利和失败具有不同蜂鸣器节奏。
- 键盘行输入两级同步、连续 5 个完整扫描帧按下／释放消抖、长按单次事件；顶层复位异步置位、两级同步释放，SW7 关闭时立即关断外设输出。

| 关卡 | 目标图案 | 拼图片数 | 初始布局 | 限时 |
| --- | --- | ---: | --- | ---: |
| 1 | 3×4 实心矩形 | 3 | 8 种，含绑定方向 | 30 s |
| 2 | 4×4 空心方框 | 4 | 8 种，含绑定方向 | 40 s |
| 3 | 6×2 实心矩形或紧凑十字形 | 4 | 每种图案 4 种，含绑定方向 | 50 s |

布局选择是固定种子 8 位 LFSR 驱动的确定性伪随机过程，周期 255。方向向量与可解布局绑定，并非对每块拼片独立均匀抽样；连续两局出现同一布局属于正常情况。

### 全部合法铺法与确认规则

目标解由离线穷举产生，并由独立枚举算法复核。几何划分按占用像素去重，不区分同形拼片编号：

| 关卡／图案 | 合法几何划分 | 带编号和朝向的验证解 |
| --- | ---: | ---: |
| 第一关矩形 | 12 | 24，直条相反朝向等价 |
| 第二关空心方框 | 1 | 24 |
| 第三关矩形 | 4 | 96 |
| 第三关十字形 | 3 | 72 |

第一关不同形拼片保留各自形状，直条的 0°／180°、90°／270°按相同几何朝向判定；第二、三关四块同形 L 拼片可以互换编号。piece_core 维护最多 12 位兼容解标志，确认时只保留与此前锁定结果及本次候选一致的完整解。因此既接受完整合法铺法，也拒绝“单块在目标内，但剩余区域已经无法铺满”的提交。

该规则保证已锁定前缀仍存在完整几何解，不保证剩余拼片在当前障碍下存在实际平移／旋转路线。确认检查占用多个 50 MHz 周期，期间忽略其他拼片按键；复位、退出 PLAY 或重新装载预览会取消未提交检查。

## 操作与显示

下表为键盘译码值。已确认上移为译码 2／丝印 KEY2，下移为译码 8／丝印 KEY4；不能把丝印 KEY4 当成译码 4。

| 译码值 | 功能 |
| ---: | --- |
| 7 | 从待机开始；在预览、游戏、胜利或失败时重新开始第一关，重装 5 秒预览、步数清零、分数恢复 99 |
| 5 | 首次选择第一块，之后在未锁定拼片间循环选择 |
| 2 / 8 | 上移 / 下移 |
| 4 / 6 | 左移 / 右移 |
| 0 | 以包围框左上角为基准，顺时针旋转 90° |
| 9 | 与至少一个完整目标解兼容时锁定；对已选未锁定拼片的不兼容确认进入失败 |

越界／碰撞操作不提交、不计步、不扣移动分、不播放移动音效。错误确认不计步；无选中拼片时确认被忽略。预览状态再次按 7 重装计时，但不重新抽取布局；布局加载器只在进入 PREVIEW 的状态边沿锁存 ROM 项。

DISP7 为最左位，DISP0 为最右位。所有未列出的数码位消隐：

| 状态 | 最终显示 |
| --- | --- |
| 自检 | 点阵全黄、八位数码管全 8，按 2 Hz 闪烁电平开关约 2 秒 |
| 待机 | DISP7 显示 5；DISP0 显示 1 |
| 预览 | DISP7 显示预览剩余秒数；DISP0 显示关卡 |
| 游戏 | DISP4–3 显示剩余时间；DISP0 显示关卡 |
| 胜利／失败 | DISP7–6 显示得分；DISP3–2 显示累计步数；DISP0 显示当前关卡 |

布局号、图案号、选中拼片号和游戏中的步数不再输出到数码管。内部步数到 99 后饱和，后续成功移动仍继续扣分。

## 工程结构与时基

| 文件 | 作用 |
| --- | --- |
| puzzle_game_top.vhd | 模块连接、复位同步释放、状态显示与输出关断 |
| game_ctrl.vhd | 六状态、三级流程、可重装游戏秒相位、ce_game_1s_o |
| layout_loader.vhd | LFSR、目标图案、可解布局及初始方向装载 |
| piece_core.vhd | 选择、移动、旋转、碰撞、串行兼容解锁定与点阵行数据 |
| goal_solutions_pkg.vhd | 12／1／4／3 种完整目标划分的压缩常量 |
| score_ctrl.vhd | 累计步数、99 分递减评分；秒扣分接入 ce_game_1s |
| buzzer_ctrl.vhd | 五类事件音效；顶层显式采用 50 MHz |
| keypad_ctrl.vhd | 4×4 键盘扫描、两级同步、5 帧消抖及单次按键事件 |
| matrix_driver.vhd / seg_driver.vhd | 点阵逐行扫描／八位数码管扫描 |
| tick_gen.vhd | 共享 500 μs 分频器产生扫描使能、自检 1 s 使能及闪烁电平 |
| puzzle_game.qpf / puzzle_game.qsf | Quartus 工程、器件、源文件及引脚／时钟约束 |

tick_gen 的自由运行 1 秒使能用于自检。game_ctrl 另有可重装的 second_phase 计数器，开始、重新开始及关卡转换时重新对齐游戏秒；输出 ce_game_1s_o，经顶层 ce_game_1s 同时驱动游戏倒计时和 score_ctrl 秒扣分。两者仍在同一 50 MHz 上升沿更新，没有增加时钟域。该路径保证预览不因自由运行秒脉冲的相位而缩短，也使超时最后一秒的评分与倒计时一致。

## 编译结果与证据归档

最终 Full Compilation 使用 Quartus II 64-Bit 9.1 Build 222（2009-10-21）：

| 项目 | 2026-10-12 14:25:18 最终结果 |
| --- | --- |
| 顶层／器件 | puzzle_game_top / EPM1270T144C5 |
| 编译状态 | Successful，0 errors，2 warnings |
| 综合／最终适配逻辑单元 | 1276 / 1252；最终 1252 / 1270（99%，余 18） |
| 引脚／UFM | 51 / 116（44%）；0 / 1 |
| 时钟约束 | clk_i 绑定 clk_i_clock，50.00 MHz，周期 20.000 ns |
| Fmax／周期 | 51.95 MHz / 19.248 ns |
| Setup／Hold slack | +0.752 ns / +1.382 ns |
| Failed paths | 0 |

两条综合警告为未使用小数点导致 seg_o[7] 固定低电平的总提示和明细。时序结论限于受约束内部路径；外部输入／输出延迟未设置，不能据此声称外设电气时序已经完整验证。

tick_gen 最终为 54 LE／29 个寄存器，旧基线为 152 LE／73 个寄存器；piece_core 为 670 LE／124 个寄存器。最终资源只余 18 LE，收尾阶段冻结当前硬件功能。

2026-10-18 已核对 [最新构建清单](evidence/preview_display_fix_build_2026-10-12.json) 中 14 个工程输入、4 份编译报告、当前 POF、3 份验证摘要和 15 份原始 VCD，共 37 项 SHA-256，全部匹配。四份报告及三份 summary 的逐字节副本保存在 [final_build_2026-10-12](evidence/final_build_2026-10-12/)，使用 .txt 后缀避免被通用 Quartus 忽略规则排除。

[首次多解构建](evidence/multisolution_build_2026-10-12.json)（03025938…CF563C7）和 [上下键／WIN 修正版](evidence/board_ui_fix_build_2026-10-12.json)（9FE68C7B…22D7A6A4）均保留为历史证据。旧副本 puzzle_game_core.pof 不作为下载或提交依据。

## 仿真与复核

simulation/results 保存实际 Quartus Functional Simulator 导出的波形，不依赖被忽略的 db 目录。现存结果包括：

| 验证组 | 已保存结果 |
| --- | --- |
| 六组模块回归 | 状态流程、评分、键盘、蜂鸣器、拼片动作和布局装载断言通过 |
| 完整多解核心 | 449 用例，75112 个输出值、3856 个脉冲窗口 |
| 共享 tick_gen | 400016 个逐周期断言，覆盖 2000／4000／6000／4001 Hz 参数和复位相位 |
| 上下键／WIN 专项 | 9 用例，332 个输出值、14 个脉冲窗口 |
| 精确预览／显示专项 | 136 用例，726570 个输出值；含 100 种开始相位、114 个精确预览区间、完整三级超时及消隐检查 |

2026-10-18 23:45:49～23:52:33（Asia/Shanghai），已在 tmp/verification_2026-10-18 全新同源镜像内重新运行上述完整回归，全部通过；[15 份新 VCD 和三份摘要](simulation/results/2026-10-18/) 单独归档，[本轮执行与哈希清单](evidence/simulation_rerun_2026-10-18.json) 记录实际命令、参数、原始波形及夹具哈希。[实际仿真报告](evidence/simulation_rerun_2026-10-18_reports/)、[运行阶段日志](evidence/simulation_rerun_2026-10-18.log) 和 [导出后只读断言日志](evidence/simulation_rerun_2026-10-18_assertions.log) 一并保存。原 10 月 12 日清单绑定的 37 项证据在运行前后均一致，最终 POF 不变。

新回归的 game_ctrl 短基线采用 G_CLK_HZ=1；蜂鸣器采用 12000；共享时基采用 2000／4000／6000／4001；精确预览专项采用 100。仿真输入时钟均为 50 MHz，这些缩时参数不改变生产顶层 50000000 的设置。后续报告截图应以新日期目录为源，并保留信号值、绝对时间及参数说明。

多解硬件仿真覆盖 216 个带编号／朝向的完整解，分别按正序、倒序锁定，共 432 个合法用例，另有 17 个异常／控制用例。离线模型另覆盖 4752 个解／锁定顺序组合及 18864 个前缀。确认延迟为采样按键后 200～680 ns，事件宽度 20 ns；不声称硬件仿真穷举了全部锁定顺序。

预览／显示专项以 50 MHz 仿真时钟运行，计时 DUT 的 G_CLK_HZ 缩为 100，按时钟个数验证逻辑秒长；生产顶层仍为 50000000。显示测试使用逐字提取的实际顶层显示过程、输出门控和实际 seg_driver。该测试不等于 5 秒真实时间整机仿真，也不等于完整键盘到三关胜利的整机仿真。

从 simulation 目录可复核既存结果（部分验证器会刷新 JSON 摘要）：

    node .\verify_results.js
    node .\verify_multisolution_results.js
    node .\tick_gen\test_tick_gen.js verify .\results\tick_gen.vcd
    node .\board_ui\verify_board_ui_results.js
    node .\preview_display\verify_preview_display_results.js

根目录的 verify_layouts.js、verify_level3.js、verify_goal_solutions.js 用于布局、LFSR 和目标解 ROM 复核。完整重现脚本为 simulation/run_all.ps1，默认包含全部专项；-CoreOnly 仅运行六组既有回归。工具不在 PATH 时可指定：

    .\simulation\run_all.ps1 -QuartusBin "D:\quartus\QuartusII91\QuartusII91\quartus\bin64"

详细执行说明见 [simulation/README.md](simulation/README.md)；其中旧版本的显示、下载和待验收叙述应以本 README 及最终事实表为准。本轮仅在隔离镜像重新生成模块功能网表和仿真结果，未重新执行整机 Full Compilation、烧录或覆盖原有结果。

## 课程材料与图稿

- **正式设计方案**：[LaTeX 源文件](deliverables/latex/actual_design_scheme.tex)、[提交 PDF](output/pdf/题目4实际设计方案.pdf)，本轮按最终 14:25 版定稿。
- **课程实验报告**：[LaTeX源码](deliverables/latex/final_lab_report.tex)、[提交PDF](output/pdf/题目4课程实验报告.pdf)，24页，覆盖原始八项要求，附AI工具与真实提示词、完整带注释顶层代码。
- **答辩 PPT**：[可编辑答辩稿](output/pptx/题目4答辩.pptx)、[源码及素材](deliverables/slides/)，14页，前12页主讲、末2页备查；历史速查表不作为本次PPT。
- **完整工程单独提交包**：[工程ZIP](output/engineering/题目4完整工程.zip)，包含全部12份VHDL、QPF/QSF、规范POF及最终编译下载证据；所有输入与已实测版本一致。
- **提交核对**：[材料清单](deliverables/SUBMISSION_CHECKLIST.md)、[本轮发布清单](evidence/course_wrapup_release_2026-10-19.json)。尚未代为向课程平台提交。
- **历史材料**：[初步设计方案](output/pdf/题目4初步设计方案.pdf) 和旧 Word 工作稿保留作过程记录，不视为本轮正式交付件。

正式方案的主要图稿为 [系统结构图](figures/system_architecture_current.png)、[状态机图](figures/state_machine_current.png)、[程序流程图](figures/puzzle_game_program_flowchart.png)。对应 SVG／drawio 与位图按各图实际文件保留，图示用于说明设计，不作为仿真通过证据。

figures/quartus_raw_current_*.png 是 2026-10-12 早期多解版本的真实 Quartus 界面截图；compile_report_2026-10-12.png 也早于最终 14:25 构建。它们可解释对应版本的模块行为，不能代替最终资源报告或后续预览／显示专项波形。原始 PNG 不修补、重绘或改写；正文如需裁切和注解，由 LaTeX 单独完成。

figures/raw_views 下的代表性 VCD 展示窗口保留原信号变化和绝对时间，其头部记录来源及哈希；120192 次回读比较属于当时生成该展示窗口的检查记录。其来源若与最终原始 VCD 哈希不同，应标注为历史展示。最终结论仍以最新清单绑定的原始 VCD、断言摘要和归档报告为准。旧 quartus_clean_sim_*、quartus_raw_sim_* 和 wave_*_current 辅助图保留为历史材料。

## 上板状态与收尾

当前 AC82935A…73933B01 镜像通过 USB-Blaster [USB-0] 写入唯一 EPM1270，JTAG 链位置 1，JTAG ID 0x020A30DD。2026-10-12（Asia/Shanghai）：

- 14:39:08～14:39:27 执行 Program／Verify，成功，0 errors、0 warnings；[原始日志](evidence/hardware_programming_preview_display_fix_2026-10-12_PV.log)。
- 14:40:18～14:40:31 独立 Verify，成功，0 errors、0 warnings；[原始日志](evidence/hardware_programming_preview_display_fix_2026-10-12_V.log)。
- 最新构建清单记录用户下载后手工检查三关正常、符合要求；用户于本轮告知已线下向老师演示。未记录演示日期、教师反馈、成绩或逐项测试照片，不补写这些细节。

旧版 9 月 28 日和 10 月 12 日较早下载记录保持原样，仅证明各自镜像。若未来确需重新下载，应核对 AC82935A…73933B01，使用板载 50 MHz 时钟、正确连接和 BEEP 开关；SW7 关闭复位，开启后自检。当前演示已完成，收尾不以重新演示或补拍照片为前提。

Windows 端的工程、仿真、截图及全部收尾材料已完成。先阅读 [材料清单](deliverables/SUBMISSION_CHECKLIST.md)，再按 [课程收尾清单](deliverables/TODAY_CHECKLIST.md) 核对实际提交要求。若后续换到Mac，[接手说明](deliverables/MAC_HANDOFF.md) 保留字体和编译指引。原始课程要求与板卡资料保存在 [requirements](requirements/)。文件存在和 Git 推送均不代表已向课程平台提交。

## 已知限制

- 逻辑单元利用率 99%，剩余 18 LE；继续叠加功能必须重新适配和检查时序。
- 随机布局及方向来自固定种子 LFSR 和预验证 ROM，方向并非独立均匀抽样。
- 几何可完成性不等同于当前障碍下存在可移动路线。
- 旋转固定以包围框左上角为基准；内部步数与结局显示上限 99。
- 工程面向 Quartus II 9.1／MAX II；更换工具版本需重新核对器件支持、引脚与时序。

## 作者

- 姓名：刘稣安
- 学号：2024210879
- 班级：2024211204
