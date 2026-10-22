# 最终版本事实表（2026-10-18）

此表是课程材料收尾的统一事实入口。最终硬件为 2026-10-12 14:25:18 构建，不将后续材料编辑日期称为新的硬件构建日期。原始依据为 [preview_display_fix_build_2026-10-12.json](preview_display_fix_build_2026-10-12.json)，其历史内容保持不变。

## 可直接引用的最终数据

| 事实 | 最终值／适用边界 |
| --- | --- |
| 课程／题目 | 数字电路与逻辑设计实验（下），题目 4：8×8 双色点阵拼图游戏 |
| 作者 | 刘稣安；2024210879；2024211204 |
| 工具／器件 | Quartus II 64-Bit 9.1 Build 222；MAX II EPM1270T144C5 |
| 顶层／时钟 | puzzle_game_top；50 MHz 单主时钟 |
| Full Compilation | 2026-10-12 14:25:18，Successful，0 errors、2 warnings |
| 综合／适配逻辑单元 | 1276／1252；最终 1252 / 1270（99%），剩余 18 |
| 引脚／UFM | 51 / 116（44%）；0 / 1 |
| 内部时钟约束 | clk_i 绑定 clk_i_clock，50.00 MHz，20.000 ns |
| Fmax／周期 | 51.95 MHz／19.248 ns |
| setup／hold slack | +0.752 ns／+1.382 ns |
| failed paths | 0；外部 I/O 延迟未约束 |
| 模块资源 | tick_gen 54 LE／29 寄存器；piece_core 670／124；game_ctrl 88／39 |
| 规范镜像 | puzzle_game.pof，27319 bytes，Assembler checksum 0x0055B947 |
| 镜像 SHA-256 | AC82935AFC1C3D957AE3EA0A15F98C064D2A016B12A7FC8BDFAA82DE73933B01 |

两条 warning 是未使用小数点输出 seg_o[7] 恒低的总提示和明细。不能用综合资源数替代最终适配数，也不能把未约束外设延迟说成已满足全部电气时序。

## 最终行为口径

- 六状态：SELF_TEST、STANDBY、PREVIEW、PLAY、WIN、LOSE；三级限时 30／40／50 秒，预览完整 5 秒。
- game_ctrl 独立 second_phase 按 START／重新开始／自动下一关重装；顶层仍以 50000000 主时钟周期定义 1 秒。ce_game_1s_o 经 ce_game_1s 同时用于倒计时与 score_ctrl 秒扣分。tick_gen 自由运行 1 秒使能用于自检。
- 预览只显示 DISP7 倒计时和 DISP0 关卡；PLAY 只显示 DISP4–3 剩余时间和 DISP0 关卡；结局显示 DISP7–6 得分、DISP3–2 累计步数和 DISP0 关卡，其余位消隐。内部步数／评分保留。
- 译码 2／8 上下，4／6 左右，0 顺时针旋转，5 选择，9 确认，7 开始／重启；实际板面 KEY2 对应上移、KEY4 对应下移。
- WIN 图案常量为 3C4281A599423C00。PLAY 初始无选中全红，选择绿，锁定黄。
- 完整目标划分数 12／1／4／3；带编号／朝向的验证解 24／24／96／72。确认维护仍可完成的几何前缀，不保证剩余拼片有无障碍移动路线。
- 随机初态来自 8 位固定种子 LFSR 和可解 ROM，方向与布局绑定；不是独立均匀随机旋转。

## 验证与实际验收

| 类型 | 已有事实 |
| --- | --- |
| 六组模块回归 | 最新清单记录 PASS |
| 多解 | 449 用例，75112 输出值，3856 脉冲窗口；20 ns 事件，200～680 ns 确认延迟 |
| 离线模型 | 4752 个解／锁定顺序组合，18864 个前缀；68 个压缩 ROM 姿态复核 |
| 共享定时器 | 400016 个逐周期断言，含异步复位、重启相位和非整除参数 |
| UI | 9 用例，332 输出值，14 脉冲窗口 |
| 预览／显示 | 136 用例，726570 输出值；100 个 START 相位，114 个精确预览区间，完整三级超时 |
| 最终 PV | 2026-10-12 14:39:08～14:39:27，成功，0 errors／warnings |
| 最终独立 V | 2026-10-12 14:40:18～14:40:31，成功，0 errors／warnings |
| 实际三关 | 最新构建清单记录用户手工检查三关正常、符合要求 |
| 老师演示 | 用户在本轮告知已线下向老师完成实验演示，具体演示日期未给出 |

时间均采用 Asia/Shanghai。PV／V 目标为 USB-Blaster [USB-0] 上唯一 EPM1270，链位置 1，JTAG ID 0x020A30DD。原始 [PV 日志](hardware_programming_preview_display_fix_2026-10-12_PV.log) 与 [V 日志](hardware_programming_preview_display_fix_2026-10-12_V.log) 保留。

计时专项使用 50 MHz 仿真时钟、DUT G_CLK_HZ=100 的加速逻辑秒；不是完整 5 秒真实时间整机仿真。硬件多解仿真对全部编号解采用正／倒两种锁定顺序，未穷举全部顺序。UI 和显示专项不等于完整键盘到三关 WIN 的整机仿真。未记录独立仪器测得的预览秒长、教师评语、成绩、逐项验收或照片，不推断或补造这些内容。

## 哈希核对与归档副本

2026-10-18 核对最新硬件构建 JSON 列出的 14 个工程输入、4 份编译报告、当前 POF、3 份结果摘要和 15 份原始波形，共 37 个 SHA-256，全部匹配。该事实描述 10 月 12 日原始证据；下述新回归也在开始和结束时确认这 37 项未变。本轮未重新执行整机 Full Compilation 或烧录。四份报告在下表中与最新硬件 JSON 的 reportSha256 同值；三份 summary 不在该 JSON 的哈希列表中，归档时与当前原件逐字节核对一致。

为绕开已有 *.rpt／*.summary 忽略规则，归档名追加 .txt，文件内容未转换换行、编码或文字。

| 归档文件（相对本目录） | SHA-256 |
| --- | --- |
| [final_build_2026-10-12/puzzle_game.fit.rpt.txt](final_build_2026-10-12/puzzle_game.fit.rpt.txt) | 129B91F8B0F34D258F39B0D0FC27BF3CEF1D5A9954B632E6927622147CF46551 |
| [final_build_2026-10-12/puzzle_game.tan.rpt.txt](final_build_2026-10-12/puzzle_game.tan.rpt.txt) | 3008CD7F28A337664DE269454CF1F9E7DA5C98C2E0954442E049ACACA228E4F9 |
| [final_build_2026-10-12/puzzle_game.flow.rpt.txt](final_build_2026-10-12/puzzle_game.flow.rpt.txt) | 1154C0DE560B45014319F880B716D5D53CC782CBD6AB0BC888E99D9610BE7562 |
| [final_build_2026-10-12/puzzle_game.asm.rpt.txt](final_build_2026-10-12/puzzle_game.asm.rpt.txt) | 4A4037C0F09BE5023451DAAF1F607F1115A29029539055AB1DD482529A29B0F8 |
| [final_build_2026-10-12/puzzle_game.fit.summary.txt](final_build_2026-10-12/puzzle_game.fit.summary.txt) | F70A273AD92E4309A7CC3CBD79A374288696DF3A4AEF566F1D9B413FCDA09DE5 |
| [final_build_2026-10-12/puzzle_game.tan.summary.txt](final_build_2026-10-12/puzzle_game.tan.summary.txt) | 49EEB2CDE3FF250D6E8FCAA113FE2154EBA8D19C20C58C2E79DE3B540883E186 |
| [final_build_2026-10-12/puzzle_game.map.summary.txt](final_build_2026-10-12/puzzle_game.map.summary.txt) | CF9A635DDAA82B886FCE47158E7BAD4FC24A78FFFBD534721504826E40B84442 |

## 2026-10-18 同源重新仿真

用户授权后，2026-10-18 23:45:49～23:52:33（Asia/Shanghai）在 tmp/verification_2026-10-18 新建镜像内运行 simulation/run_all.ps1 -SkipPlots，QuartusBin 为 D:/quartus/QuartusII91/QuartusII91/quartus/bin64。镜像仅复制 12 份顶层 VHDL、工程／验证脚本和必要仿真项目／wrapper，不带旧数据库或旧刺激／结果 VCD。完整六模块、多解、共享时基、UI、预览／显示回归全部通过，数量与上表一致。

- [simulation_rerun_2026-10-18.json](simulation_rerun_2026-10-18.json)：执行起止时间、命令、同源脚本与夹具哈希、15 份新 VCD／三份摘要哈希、参数范围、原始 37 项及 POF 前后不变记录。
- [simulation/results/2026-10-18](../simulation/results/2026-10-18/)：15 份实际 Quartus 导出 VCD 与三份 PASS 摘要，归档副本与镜像导出文件逐字节一致。
- [simulation_rerun_2026-10-18_reports](simulation_rerun_2026-10-18_reports/)：15 份实际 Simulator .sim.rpt 的原字节 .txt 副本。
- [阶段日志](simulation_rerun_2026-10-18.log) 与 [导出后只读断言日志](simulation_rerun_2026-10-18_assertions.log)：PowerShell 阶段日志未完整捕获原生命令输出，故另保存实际模拟器报告，并对已导出的六模块和 tick 波形只读复核、捕获断言输出；没有因此重跑仿真或改写波形。

所有输入仿真时钟为 50 MHz；game_ctrl 短基线 G_CLK_HZ=1，buzzer=12000，tick=2000／4000／6000／4001，preview timer=100，硬件仍为 50000000。六模块刺激生成器中的固定旧日期头不作修改，真实执行时间由本轮记录和模拟器结果头给出。新截图／标注应引用新日期 VCD，保持真实信号值和绝对时间轴，不能把缩时逻辑秒写成真实秒测量。

## 材料与历史边界

2026-10-22已继承Mac修订，在Windows优化为35页报告和14页PPT，最新路径与哈希见[本机续修清单](../mac_work/local_release_2026-10-22.json)。下列10月19日材料保留为已发布基线；本次续修未修改硬件、原始VCD或截图。

正式设计方案对齐上述最终版本定稿，路径为 [actual_design_scheme.tex](../deliverables/latex/actual_design_scheme.tex) 和 [题目4实际设计方案.pdf](../output/pdf/题目4实际设计方案.pdf)。2026-10-19在本机完成[24页课程报告](../output/pdf/题目4课程实验报告.pdf)、[14页答辩PPT](../output/pptx/题目4答辩.pptx)和[独立完整工程包](../output/engineering/题目4完整工程.zip)，核对记录见[本轮发布清单](course_wrapup_release_2026-10-19.json)。旧Word、初步方案和上板答辩速查表均保留为历史稿；尚未代为向课程平台提交。

首次多解与 13:36 UI 修版的 JSON／日志不覆盖最终 14:25 镜像。早期 compile_report_2026-10-12.png、quartus_raw_current_* 截图以及 raw_views 展示窗口保持来源和版本标签，不用来冒充最终编译／专项截图。正式提交完成后再记录提交日期和回执；本地文件存在不等于外部已提交。
