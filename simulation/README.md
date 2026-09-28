# Quartus 功能仿真（实验报告素材）

本目录保存问题 4 拼图游戏的六组关键功能仿真。仿真器为 Quartus II 9.1 自带 Functional Simulator，器件与主工程一致，均为 `EPM1270T144C5`。

在 PowerShell 中运行 `./run_all.ps1` 可重新生成六组 VCD 并执行全部断言。脚本会优先从 `PATH` 查找 Quartus；若未配置，可使用 `./run_all.ps1 -QuartusBin "D:\\path\\to\\quartus\\bin64"`。`verify_results.js` 只读取 `results/*.vcd`，可直接运行 `node verify_results.js` 复核现有结果。

## 仿真覆盖

1. `game_ctrl`：上电自检、待机、START、5 秒预览、三级游戏时间装载、最终胜利、错误确认失败、超时失败及失败后重新开始。
2. `score_ctrl`：合法操作计步/扣分、每秒扣分、同周期双重扣分、关卡完成屏蔽计时扣分、重新开始清零。
3. `keypad_ctrl`：4×4 逐列扫描、异步行输入两级同步、连续 5 个完整扫描帧的按下/释放消抖、按住期间只产生一次事件及释放后再次按键。
4. `buzzer_ctrl`：移动、锁定、过关、胜利、失败五类事件的音调频率、节奏静音间隔以及效果结束后静音。
5. `piece_core`：进入 `PLAY` 后初始无选中且全部为红色、首次 SELECT 选中第一块并显示绿色、90° 旋转、合法移动、边界拒绝、拼图片碰撞拒绝、错误确认脉冲以及目标位置锁定。
6. `layout_loader`：LFSR 在每次进入预览状态时选择布局；三关均载入所选 ROM 项绑定的初始方向，第三级同时随机选择目标图案。

为了缩短状态机仿真时间，`ce_1s` 由测试向量直接产生加速脉冲；它在真实系统中仍由 50 MHz 时钟分频得到，因此状态转移逻辑没有改变。蜂鸣器测试包装层把新增的 `G_CLK_HZ` 设为 12 kHz，以较少时钟周期检查各音调周期；`puzzle_game_top` 仍对 `buzzer_ctrl` 显式映射 50 MHz，硬件音调不变。

## 报告用图片

以下图片均为 Quartus II 9.1 仿真窗口的完整原始截图，只在软件内执行了 `Fit in Window` 并展开信号名称栏；没有裁剪、标注、重绘或其他二次加工：

- `../figures/quartus_raw_sim_game_ctrl.png`
- `../figures/quartus_raw_sim_score_ctrl.png`
- `../figures/quartus_raw_sim_piece_core_actions.png`
- `../figures/quartus_raw_sim_piece_core_color.png`
- `../figures/quartus_raw_sim_layout_loader.png`

目录中原有的 SVG 波形仅作为开发阶段的辅助分析图，不用于实验报告插图。

上述 5 张既有图片覆盖 `game_ctrl`、`score_ctrl`、`piece_core` 和 `layout_loader`；新增 `keypad_ctrl` 与 `buzzer_ctrl` 两组目前分别以 `results/keypad_ctrl.vcd`、`results/buzzer_ctrl.vcd` 和自动断言留证，尚未保存专用 Quartus 界面截图。

## 复核结果

运行 `node verify_results.js` 可从 Quartus 导出的 VCD 重新检查关键时刻。当前结果为全部通过：

- 三级游戏时间分别为 30 s、40 s、50 s，最后进入 WIN；
- `level_failed` 使 PLAY 进入 LOSE，倒计时归零同样进入 LOSE，按 `7` 可重新开始；
- 分数变化为 99 → 98 → 97 → 95，重新开始后恢复 99；
- 键盘行输入经两级同步和 5 帧消抖后，两个独立按键过程各只产生一次 `7` 键事件；
- 移动音为 1.0 kHz，锁定/过关音为 1.5 kHz，胜利音为 2.0 kHz，失败音为 0.5 kHz；各节奏的静音间隔和最终静音均通过断言；
- 进入 PLAY 时无选中且全红，首次选择后第一块变绿，之后选择键使当前拼片按 1→2→3→1 循环；
- 合法旋转/右移产生接受脉冲，越界/碰撞不产生接受脉冲；
- 非目标位置或错误方向确认产生 `wrong_confirm` 脉冲，并由顶层送入状态机的失败输入；
- 目标位确认产生锁定脉冲，锁定前后红/绿通道由绿色变为黄色；
- 第一、二、三级均装载非零初始方向向量；第三级仿真先后选中图案 2 和图案 1，并装载不同布局与方向。

顶层另采用异步置位、两级同步释放的复位结构，保证所有内部状态机在 50 MHz 时钟边沿整齐离开复位；该结构属于顶层集成措施，不在上述六个子模块的独立 VCD 中重复建模。最新 Full Compilation 为 0 errors、2 warnings、1231/1270 LE（97%）、51/116 pins，具名 50 MHz 约束下 Fmax 54.39 MHz、setup slack +1.613 ns、hold slack +1.426 ns、failed paths 0；唯一规范下载文件为 `../puzzle_game.pof`，SHA-256 为 `A94316B6C000D646B3A726AAEABCBB7036059CFF2F17266F707B70B371B757D8`。该 POF 已于 2026-09-28 完成一次 Program/Verify 和一次独立 Verify；板级功能现象仍待 A01--A20 实物检查。
