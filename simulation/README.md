# Quartus 功能仿真与完整多解回归

本目录保存问题 4 拼图游戏的六组既有功能仿真、完整多解核心回归、共享定时器回归、上下键／WIN 图案专项，以及完整预览计时／数码管消隐专项。仿真器为 Quartus II 9.1 自带 Functional Simulator，测试工程器件与主工程一致，均为 `EPM1270T144C5`。

在 PowerShell 中运行 `./run_all.ps1` 会先检查源代码约定和全部目标解 ROM，再重新生成各组原始 VCD 并执行断言。脚本会优先从 `PATH` 查找 Quartus；若未配置，可显式提供 `-QuartusBin`。`-CoreOnly` 仅运行六组既有回归，仍包含源代码与目标解 ROM 检查。`-SkipPlots` 跳过开发辅助波形图生成，只保存实际仿真结果。

```powershell
# 在仓库根目录执行完整回归
.\simulation\run_all.ps1 -QuartusBin "D:\quartus\QuartusII91\QuartusII91\quartus\bin64"

# 新增测试可独立执行
.\simulation\run_multisolution.ps1 -QuartusBin "D:\quartus\QuartusII91\QuartusII91\quartus\bin64"
.\simulation\tick_gen\run_tick_gen.ps1 -QuartusBin "D:\quartus\QuartusII91\QuartusII91\quartus\bin64"
.\simulation\run_board_ui.ps1 -QuartusBin "D:\quartus\QuartusII91\QuartusII91\quartus\bin64"
.\simulation\run_preview_display.ps1 -QuartusBin "D:\quartus\QuartusII91\QuartusII91\quartus\bin64"
```

已有结果不依赖被忽略的 `db/` 目录。安装 Node.js 后，在 `simulation` 目录直接复核：

```powershell
node .\verify_results.js
node .\verify_multisolution_results.js
node .\tick_gen\test_tick_gen.js verify .\results\tick_gen.vcd
node .\board_ui\verify_board_ui_results.js
node .\preview_display\generate_preview_display_stimuli.js
node .\preview_display\verify_preview_display_results.js
node ..\verify_goal_solutions.js
```

多解复核器会更新 `results/multisolution_verification.json`，并记录四组原始 Quartus VCD 的 SHA-256；其 `result` 必须为 `PASS`。仅有激励和预期清单不能视为仿真通过。

## 仿真覆盖

1. `game_ctrl`：上电自检、待机、START、5 秒预览、三级游戏时间装载、最终胜利、错误确认失败、超时失败及失败后重新开始。
2. `score_ctrl`：合法操作计步/扣分、每秒扣分、同周期双重扣分、关卡完成屏蔽计时扣分、重新开始清零。
3. `keypad_ctrl`：4×4 逐列扫描、异步行输入两级同步、连续 5 个完整扫描帧的按下/释放消抖、按住期间只产生一次事件及释放后再次按键。
4. `buzzer_ctrl`：移动、锁定、过关、胜利、失败五类事件的音调频率、节奏静音间隔以及效果结束后静音。
5. `piece_core`：进入 `PLAY` 后初始无选中且全部为红色、首次 SELECT 选中第一块并显示绿色、90° 旋转、合法移动、边界拒绝、拼图片碰撞拒绝、不兼容确认脉冲以及合法确认锁定。
6. `layout_loader`：LFSR 在每次进入预览状态时选择布局；三关均载入所选 ROM 项绑定的初始方向，第三级同时随机选择目标图案。
7. `multisolution`：以独立像素精确覆盖枚举产生全部带编号／朝向的完整解，验证全部合法铺法、锁定前缀兼容性、黄色情况、锁定后 SELECT 跳过、异常提交及取消／忙碌控制。
8. `tick_gen`：与原四个独立分频周期逐上升沿比较，验证共享计数器保持脉冲与翻转相位，覆盖非整除时钟参数和非时钟沿异步复位。
9. `board_ui`：实际核心上下动作交换、左右不变、垂直边界／碰撞及随后锁定；实际点阵驱动扫描从顶层提取的 WIN 图案并检查 PLAY 行直通。
10. `preview_display`：局部游戏秒计时的全局相位扫描、重新开始、自动换关、三关完整超时、计分／计步同步，以及实际顶层显示逻辑和段驱动的逐位消隐。

为了缩短既有状态机基线仿真，`game_ctrl_sim_top` 把 `game_ctrl.G_CLK_HZ` 设为 1，代表每个时钟周期对应一个逻辑秒。`ce_1s_i` 只用于自检；预览和拼图倒计时由实际控制器内部局部计数器产生，不能再用全局 `ce_1s_i` 直接加速或控制。新相位专项将参数设为 100，每个逻辑秒经过 100 个输入时钟，独立逐周期检查计数逻辑。真实顶层显式设置 50,000,000，故每个逻辑秒正好经过 50,000,000 个时钟。蜂鸣器测试包装层把 `G_CLK_HZ` 设为 12 kHz，以较少时钟周期检查各音调周期；真实顶层仍映射 50 MHz，硬件音调不变。缩小参数的仿真不等于运行了完整的真实 5 秒。

## 完整多解确认

`verify_goal_solutions.js` 分别使用像素集合枚举和精确覆盖搜索，核对全部几何解、同形拼片编号排列，并解释实际压缩 VHDL 常量函数，逐项比较全部 68 个 ROM 位姿：

| 目标 | 几何解 | 独立测试枚举的带编号／朝向解 |
| --- | ---: | ---: |
| 第一关 3×4 矩形 | 12 | 24，含直条相反朝向 |
| 第二关空心方框 | 1 | 24 |
| 第三关 6×2 矩形 | 4 | 96 |
| 第三关十字形 | 3 | 72 |

`generate_multisolution_stimuli.js` 独立从拼片像素定义枚举答案，不读取硬件 ROM。它生成 216 个带编号／朝向答案各自的正序、倒序锁定，共 432 个合法用例，加上 17 个异常／控制用例，共 449 个用例。清单要求检查 75,112 个输出值、3,856 个脉冲窗口，并在锁定前后扫描全部八行以检查红绿颜色和完成状态。

异常用例包括：目标外提交；单片位于目标内但不能扩展为完整铺法；来自不同完整解且与已锁定前缀冲突的提交；无选中确认；检查忙碌时按键；复位、离开 `PLAY` 或重新装载取消待提交确认；合法移动与后续完成保持正常。

离线模型还检查全部 4,752 个编号解／锁定顺序组合及 18,864 个前缀。硬件网表仿真仅对每个完整编号解执行正序、倒序两种锁定顺序，不能把离线全排列检查描述成硬件全排列仿真。核心使用最多 12 位兼容解集合；接受锁定意味着存在完整几何铺法，不意味着剩余拼片在当前障碍下必然有可行的移动路线。

该回归使用真实 50 MHz、20 ns 周期，确认操作统一等待 900 ns 后检查结果。为缩短执行时间，四组使用独立工程数据库并行仿真，结果文件如下：

| 分组 | 用例数（含异常用例） | Quartus 原始结果 |
| --- | ---: | --- |
| 第一关 | 56 | `results/multisolution_level1.vcd` |
| 第二关 | 50 | `results/multisolution_level2.vcd` |
| 第三关矩形 | 195 | `results/multisolution_level3_rectangle.vcd` |
| 第三关十字形 | 148 | `results/multisolution_level3_cross.vcd` |

`multisolution/expected_multisolution.json` 只是独立预期清单，并含各组文件名和结束时间。四组实际 Quartus 结果已全部通过，`results/multisolution_verification.json` 记录 `PASS`、449 用例、75,112 个输出值与 3,856 个脉冲窗口。确认从采样按键至锁定／错误结果事件的实测延迟为 200～680 ns，事件宽度严格为一个 20 ns 时钟周期。

## 共享定时器回归

`tick_gen/tick_gen_sim_top.vhd` 同时实例化 2000、4000、6000、4001 Hz 四组参数：2000 Hz 覆盖最小合法基频，4000／6000 Hz 覆盖共享分频，4001 Hz 覆盖非整除独立取整语义。500,000 ns 仿真中有 25,000 个时钟周期，在 15,123 ns 非时钟沿拉低复位，15,128 ns 释放。

`tick_gen/test_tick_gen.js` 对每个有效上升沿以原始 `floor(G_CLK_HZ / 2000)`、`floor(G_CLK_HZ / 1000)`、`floor(G_CLK_HZ / 4)` 和 `G_CLK_HZ` 为预期，实际通过 400,016 个标量断言和 12／6／4／6 次秒脉冲。硬件时钟仍是 50 MHz，首次 500 us、1 ms、250 ms 翻转和 1 s 发生在第 25,000、50,000、12,500,000、50,000,000 个复位释放后上升沿。缩小参数回归验证计数逻辑及相位关系，不声称仿真了 50 MHz 定时器的完整一秒。

## 上下键与 WIN 图案专项回归

`board_ui` 专项已实际通过 9 个用例、332 个输出值及 14 个脉冲窗口，时钟为 50 MHz。`results/board_ui_core.vcd` 来自实际 `piece_core`，覆盖译码 `2` 上移（世界坐标 y -1）、`8` 下移（y +1）、上下往返和左右动作不变、两方向越界拒绝、两方向碰撞拒绝及移动后正确锁定。

`results/board_ui_matrix.vcd` 来自实际 `matrix_driver`，WIN 图案由顶层源码常量提取，验证反转八个字节行顺序后的两帧扫描，以及 PLAY 的拼片行数据直通。原常量 `003C4299A581423C` 改为 `3C4281A599423C00`，列内位顺序、目标图案及扫描连接不变。顶层 WIN 常量和选用分支由源码约定校验；此专项并未仿真整机完成三关进入 WIN 的全过程。

`results/board_ui_verification.json` 记录 `PASS`、输入源码哈希及两份原始 VCD 哈希。板面丝印与译码值分开记录：`KEY2` 对应上移译码 `2`，`KEY4` 对应下移译码 `8`；左右仍为译码 `4`／`6`。用户已确认先前多解版本和后续上下键／笑脸修正版的实物功能正常；此反馈不冒充全部验收表用例逐项签字。

## 完整预览与数码管消隐专项

`preview_display/generate_preview_display_stimuli.js` 生成两组测试。计时包装层实例化实际 `game_ctrl` 和 `score_ctrl`，`G_CLK_HZ=100`，输入仍为 50 MHz、20 ns 周期。独立模型按经过的时钟数计算状态、BCD 时间、局部秒使能、评分及步数，逐个有效上升沿与 Quartus 原始结果比较，不读取控制器内部计数器。

计时组扫描 START 相对于全局秒使能的全部 100 种相位。每次 START 必须经过完整 500 个时钟才由 PREVIEW 进入 PLAY，不能因全局秒脉冲马上到来而缩短首秒。各关完整超时分别要求从 PLAY 入口经过 3000、4000、5000 个时钟。另检查预览中重启、局部秒边界重启、重启与完成／失败同时发生时的优先级、换关后完整预览、末次超时计分、同周期移动与计时双重扣分、WIN／LOSE 重启、WIN 冻结及非时钟沿异步复位。

显示包装层从当前 `puzzle_game_top.vhd` 原样提取显示进程、`u_segments` 实例及 SW7 的段／位选门控，连接实际 `seg_driver`；不是另写一份参考显示逻辑作为待测模块。对每个用例扫描两帧、全部八位，并核对 32 位显示字、段选和位选。预览仅 DISP7 倒计时、DISP0 关卡；拼图仅 DISP4／3 时间、DISP0 关卡，其余位编码 F 且扫描时所有段输出为 0。自检、待机、WIN／LOSE 的末尾评分与步数仍保留，SW7 关闭时所有段和位选均关闭。

本专项范围是实际状态／计分模块和从真实顶层提取的显示支路，不是整机从键盘扫描到完成三关的联合仿真。生成的临时包装层和预期清单可以重建；源码 SHA-256、提取代码 SHA-256 及实际结果摘要保存在 `results/preview_display_verification.json`，只有实际仿真断言通过才写入 PASS。两份原始结果为 `results/preview_display_timer.vcd` 和 `results/preview_display_display.vcd`。

2026-10-12 实际执行通过：136 个用例（计时／计分 112 个、显示 24 个），726,570 个输出值（计时／计分 725,418 个、显示 1,152 个）。计时仿真包含 100 种 START 相位、114 段完整预览和三关完整超时；计时结果时长 1,813,560 ns，显示结果时长 9,670 ns。没有仿真或重绘新的报告插图。

当前预览计时／消隐功能版 Full Compilation 于 2026-10-12 14:25:18 完成：0 errors、2 warnings，1252／1270 LE（99%）、51／116 pins；Fmax 51.95 MHz，50 MHz 下 setup slack +0.752 ns、hold slack +1.382 ns，failed paths 0。规范 POF 的 SHA-256 为 `AC82935AFC1C3D957AE3EA0A15F98C064D2A016B12A7FC8BDFAA82DE73933B01`。此处编译／仿真结果不等于已下载，下载和独立校验状态以本版本的单独硬件记录为准。

## 报告用图片

以下图片均为 Quartus II 9.1 仿真窗口的完整原始截图，只在软件内执行了 `Fit in Window` 并展开信号名称栏；没有裁剪、标注、重绘或其他二次加工：

- `../figures/quartus_raw_sim_game_ctrl.png`
- `../figures/quartus_raw_sim_score_ctrl.png`
- `../figures/quartus_raw_sim_piece_core_actions.png`
- `../figures/quartus_raw_sim_piece_core_color.png`
- `../figures/quartus_raw_sim_layout_loader.png`

目录中原有的 SVG 波形仅作为开发阶段的辅助分析图，不用于实验报告插图。

这些旧截图保留为多解修正前基线。另有 `../figures/quartus_raw_current_*.png` 和当天首次多解构建截图用于已经更新的 LaTeX 方案与报告；它们覆盖首次多解及共享定时器结果，尚未同步后续上下键／WIN 行顺序修正。此次 UI 专项的当前证据为重新导出的 VCD 和自动断言结果。

上述 5 张旧图片覆盖 `game_ctrl`、`score_ctrl`、`piece_core` 和 `layout_loader`；当天首次多解版本的当前截图还包括键盘、蜂鸣器、多解与时基窗口。截图、LaTeX 与 PDF 文件本次均未改动。

## 复核结果

运行 `node verify_results.js` 可从 Quartus 导出的 VCD 重新检查关键时刻。当前结果为全部通过：

- 三级游戏时间分别为 30 s、40 s、50 s，最后进入 WIN；
- `level_failed` 使 PLAY 进入 LOSE，倒计时归零同样进入 LOSE，按 `7` 可重新开始；
- 分数变化为 99 → 98 → 97 → 95，重新开始后恢复 99；
- 键盘行输入经两级同步和 5 帧消抖后，两个独立按键过程各只产生一次 `7` 键事件；
- 移动音为 1.0 kHz，锁定/过关音为 1.5 kHz，胜利音为 2.0 kHz，失败音为 0.5 kHz；各节奏的静音间隔和最终静音均通过断言；
- 进入 PLAY 时无选中且全红，首次选择后第一块变绿，之后选择键使当前拼片按 1→2→3→1 循环；
- 合法旋转/右移产生接受脉冲，越界/碰撞不产生接受脉冲；
- 与全部兼容完整解不一致的确认产生 `wrong_confirm` 脉冲，并由顶层送入状态机的失败输入；
- 兼容确认产生锁定脉冲，锁定前后红／绿通道由绿色变为黄色；
- 第一、二、三级均装载非零初始方向向量；第三级仿真先后选中图案 2 和图案 1，并装载不同布局与方向。

上述六组既有回归已于 2026-10-12 对当前源代码重新执行并通过。新增多解全部 449 用例及 75,112 个输出值／3,856 个脉冲窗口通过，结果单独记录在 `results/multisolution_verification.json`；定时器回归已通过 400,016 个断言。顶层另采用异步置位、两级同步释放复位；该结构不在独立模块 VCD 中重复建模。

以下为先前上下键／WIN 修正版的历史构建，不代表随后预览计时／消隐修正版：Full Compilation 于 2026-10-12 13:36:04 成功，0 errors、2 warnings、1244／1270 LE（98%）、51／116 pins；50 MHz 约束下 Fmax 54.60 MHz，setup slack +1.685 ns、hold slack +1.376 ns，failed paths 0。该历史 POF SHA-256 为 `9FE68C7B9CA2BA4661875A04F1449EC69DF7584F2A30743AA921918D22D7A6A4`。

`../evidence/board_ui_fix_build_2026-10-12.json` 保存当前 14 个工程／RTL 输入、4 份编译报告和新 POF 的哈希，全部 19 个哈希已与当前文件逐项复核一致，并关联 13 份原始结果波形、验证摘要、成功下载及独立校验。`multisolution_build_2026-10-12.json` 保留为先前 `03025938…CF563C7` 多解镜像的历史记录。

先前 `03025938…CF563C7` 多解 POF 已于 2026-10-12 通过 `USB-Blaster [USB-0]` 烧录到唯一 `EPM1270`（JTAG ID `0x020A30DD`、链位置 1），`PV` 和独立 `V` 均退出码 0、0 errors、0 warnings；历史记录见 [`../evidence/hardware_programming_2026-10-12.md`](../evidence/hardware_programming_2026-10-12.md)。用户随后确认多解功能正常，并指出上下键及 WIN 笑脸方向需调整。

`9FE68C7B…22D7A6A4` UI 修正版已在完整回归和 UI 专项通过后重新下载：2026-10-12 13:43:56～13:44:15 执行 `PV`，13:45:28～13:45:40 独立 `V`，Asia/Shanghai 时区，两次均退出码 0、0 errors、0 warnings，目标仍为同一唯一 `EPM1270`。历史记录见 [`../evidence/hardware_programming_board_ui_fix_2026-10-12.md`](../evidence/hardware_programming_board_ui_fix_2026-10-12.md)。用户随后已确认当前功能正常。新预览／消隐镜像的下载证据需另行记录，不能复用这份历史下载日志。

2026-09-28 的旧 Program／Verify 和独立 Verify 对应 POF 哈希 `A94316B6C000D646B3A726AAEABCBB7036059CFF2F17266F707B70B371B757D8`；旧记录保持不变，不能替代当前多解程序的新下载记录。
