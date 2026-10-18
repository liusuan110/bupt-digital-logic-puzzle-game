# 最终 Quartus 编译与验证摘要

本摘要于 2026-10-18 统一为当前 **2026-10-12 14:25:18 精确预览计时／显示消隐修正版**。最终镜像保留完整多解确认、上下键映射及胜利图案方向修正。旧构建 JSON 和旧下载日志保持原样，只用于其对应版本。

## 最终编译数据

| 项目 | 当前值 | 原始／归档依据 |
| --- | --- | --- |
| Full Compilation | Successful，2026-10-12 14:25:18；0 errors、2 warnings | [flow.rpt](final_build_2026-10-12/puzzle_game.flow.rpt.txt) |
| 工具 | Quartus II 64-Bit 9.1 Build 222，10/21/2009 SJ Full Version | flow.rpt |
| 顶层／器件 | puzzle_game_top / MAX II EPM1270T144C5 | flow.rpt |
| Timing Models／时序要求 | Final / Met timing requirements: Yes | flow.rpt |
| 综合逻辑单元 | 1276 | [map.summary](final_build_2026-10-12/puzzle_game.map.summary.txt) |
| 最终适配逻辑单元 | 1252 / 1270，99%，剩余 18 | [fit.summary](final_build_2026-10-12/puzzle_game.fit.summary.txt) |
| 引脚／UFM | 51 / 116（44%）；0 / 1 | fit.summary |
| clk_i 约束 | 具名 clk_i_clock，50.00 MHz，20.000 ns | [tan.rpt](final_build_2026-10-12/puzzle_game.tan.rpt.txt)、[tan.summary](final_build_2026-10-12/puzzle_game.tan.summary.txt) |
| Fmax／周期 | 51.95 MHz / 19.248 ns | tan.summary |
| 最差建立／保持裕量 | +0.752 ns / +1.382 ns | tan.summary |
| 失败路径 | 0 | tan.summary |
| Assembler | Successful，2026-10-12 14:25:16；0 errors、0 warnings | [asm.rpt](final_build_2026-10-12/puzzle_game.asm.rpt.txt) |
| POF checksum | 0x0055B947 | asm.rpt |

综合阶段的 1276 不等于最终适配的 1252。两条综合警告是同一事项的总提示和明细：未使用小数点输出 seg_o[7] 固定为低电平。具名 50 MHz 内部时钟路径建立／保持均满足约束；外部输入输出延迟 Required Time 为 None，不能据此声称外设电气时序已完整验证。

[fit.rpt](final_build_2026-10-12/puzzle_game.fit.rpt.txt) 的层次资源表给出：tick_gen 为 54 LE／29 个寄存器，piece_core 为 670 LE／124 个寄存器，game_ctrl 为 88 LE／39 个寄存器。旧 tick_gen 基线为 152 LE／73 个寄存器。当前仅余 18 LE，课程收尾冻结硬件功能。

## 最终行为与秒相位

game_ctrl 的 second_phase 是同一 50 MHz 主时钟下的可重装计数器。START、预览中重新开始、游戏及结局重新开始、完成前两关进入下一关预览，均重新装载秒相位，保证完整 5 秒预览。生产 G_CLK_HZ 为 50000000，预览对应 250000000 个主时钟周期；三级 PLAY 时限为 30／40／50 秒。

game_ctrl 输出 ce_game_1s_o，经顶层 ce_game_1s 同时供倒计时和 score_ctrl 秒扣分使用，两者在同一主时钟上升沿采样，包括超时最后一秒。tick_gen 的自由运行 ce_1s 保留用于自检，不再直接作为 PLAY 计分的秒脉冲。该实现仍属于单主时钟与时钟使能结构。

| 状态 | 最终数码管字段；其余位消隐 |
| --- | --- |
| 待机 | DISP7=5，DISP0=1 |
| 预览 | DISP7=预览剩余秒数，DISP0=关卡 |
| PLAY | DISP4–3=剩余时间，DISP0=关卡 |
| WIN／LOSE | DISP7–6=得分，DISP3–2=累计步数，DISP0=当前关卡 |

游戏中布局号、图案号、选中片号和步数不输出到数码管。计步计分逻辑保留，结局统一显示。译码 2 上移、8 下移，4／6 左右不变；WIN 常量为 3C4281A599423C00。

完整多解确认仍使用最多 12 位兼容解集合和共享串行比较器。四种目标的几何划分数量为 12／1／4／3，68 个压缩 ROM 姿态经独立枚举复核。几何可完成性不保证当前障碍下存在实际移动路线。

## 镜像、哈希与编译报告归档

| 项目 | 最终值 |
| --- | --- |
| 唯一规范镜像 | [puzzle_game.pof](../puzzle_game.pof)，27319 bytes |
| SHA-256 | AC82935AFC1C3D957AE3EA0A15F98C064D2A016B12A7FC8BDFAA82DE73933B01 |
| 原始构建清单 | [preview_display_fix_build_2026-10-12.json](preview_display_fix_build_2026-10-12.json) |
| 本轮事实核对 | [final_version_facts_2026-10-18.md](final_version_facts_2026-10-18.md) |

2026-10-18 只读核对最新硬件构建清单中的 14 个工程输入、4 份编译报告、POF、3 份验证 JSON 和 15 份原始 VCD，共 37 个 SHA-256，全部一致。后续本轮同源重新仿真在隔离镜像执行，原 37 项运行前后均不变；未修改规范 RTL／QSF、执行整机 Full Compilation 或烧录。

为防止根目录 Quartus 通用忽略规则遗漏证据，四份原始报告和三份 summary 被逐字节复制到 [final_build_2026-10-12](final_build_2026-10-12/)，追加 .txt 后缀。四份报告副本的哈希与原始构建清单相同，三份 summary 与当前原件相同；完整清单见最终事实表。旧副本 puzzle_game_core.pof 不作为规范下载文件。

## 保存的仿真结果与适用范围

| 验证 | 结果 |
| --- | --- |
| 六组既有模块回归 | PASS，涵盖流程、评分、键盘、蜂鸣器、拼片动作及布局装载 |
| 完整多解核心 | PASS，449 用例、75112 个输出值、3856 个脉冲窗口 |
| 共享定时器 | PASS，400016 个逐周期断言，2000／4000／6000／4001 Hz 参数 |
| 上下键／WIN 专项 | PASS，9 用例、332 个输出值、14 个脉冲窗口 |
| 预览／显示专项 | PASS，136 用例、726570 个输出值；112 个计时用例、24 个显示用例 |

上述完整功能回归于 2026-10-18 23:45:49～23:52:33 在独立同源镜像重新执行并全部通过，[新原始结果与摘要](../simulation/results/2026-10-18/) 保留独立日期目录。[本轮证据清单](simulation_rerun_2026-10-18.json) 记录源文件／夹具／新 VCD 哈希、参数和实际执行时间；[15 份实际仿真报告](simulation_rerun_2026-10-18_reports/) 与 [只读断言日志](simulation_rerun_2026-10-18_assertions.log) 作为补充。该重新仿真不改变本摘要的 14:25:18 硬件编译版本或原始 10 月 12 日证据。

[多解验证摘要](../simulation/results/multisolution_verification.json) 绑定四份实际 Quartus VCD。硬件仿真覆盖 216 个编号／朝向解各自正序和倒序锁定，共 432 个合法用例，另有 17 个异常／控制用例。离线检查另覆盖 4752 个解／顺序组合和 18864 个前缀。采样按键至确认结果事件延迟 200～680 ns，事件宽度 20 ns；未声称硬件仿真穷举全部锁定顺序。

[UI 验证摘要](../simulation/results/board_ui_verification.json) 覆盖实际 piece_core 方向、边界／碰撞及后续锁定，以及实际 matrix_driver 两帧胜利图案和 PLAY 直通。顶层 WIN 常量／分支是源码契约检查，不是整机三关到 WIN 的全过程仿真。

[预览／显示摘要](../simulation/results/preview_display_verification.json) 覆盖 100 种 START 相位、114 个精确预览区间、30／40／50 秒完整超时、重新开始、评分同步与未要求数码位消隐。仿真主时钟为 50 MHz，计时 DUT 的 G_CLK_HZ 缩为 100；显示 DUT 使用逐字提取的实际顶层显示过程、输出门控和实际 seg_driver。该测试验证时钟计数语义，不声称进行了 5 秒真实时间或完整键盘到 WIN 的整机仿真。

## 下载与实际演示

最终 AC82935A…73933B01 镜像经 USB-Blaster [USB-0] 下载至唯一 EPM1270，链位置 1，JTAG ID 0x020A30DD，silicon ID ALTERA04-1。2026-10-12 Asia/Shanghai：

- 14:39:08～14:39:27 Program／Verify：成功，0 errors、0 warnings；[PV 原始日志](hardware_programming_preview_display_fix_2026-10-12_PV.log)。
- 14:40:18～14:40:31 独立 Verify：成功，0 errors、0 warnings；[V 原始日志](hardware_programming_preview_display_fix_2026-10-12_V.log)。

最新构建清单已记录用户下载后手工检查三关正常、符合要求。用户于本轮告知已线下向老师演示，故不再将“上板演示”列为待办。演示具体日期、教师意见、成绩、逐项实测和照片未给出；没有独立仪器测得的 5 秒时长记录。不扩写这些事实，也不把编程校验等同于物理功能观察。

9 月 28 日旧基线、10 月 12 日首次多解和 13:36 上下键／WIN 修版的 JSON／下载日志均保持历史原貌。原来的“仍待实物确认”描述属于当时状态，不能覆盖最新三关检查及本轮演示完成的用户报告。

## 文档状态

- 正式设计方案：[源码](../deliverables/latex/actual_design_scheme.tex)、[PDF](../output/pdf/题目4实际设计方案.pdf)，本轮对齐最终 14:25 版定稿；结构、状态机、流程图按本轮新图呈现。
- 课程实验报告：[现有稿](../deliverables/latex/final_lab_report.tex) 仍待后续同步最终显示、秒相位、资源时序和上板／演示状态；现有稿不作为最终报告。
- 答辩 PPT 尚待制作、核对与提交；旧上板答辩速查表、初步方案和旧 Word 工作稿均为历史材料。
- 早期 quartus_raw_current_* 与 compile_report_2026-10-12.png 只证明其对应早期版本。最终资源以归档报告为准，最终专项结论以最新清单绑定的 VCD／验证摘要为准，不能将旧截图改写为最新截图。
