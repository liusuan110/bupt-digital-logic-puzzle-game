# Quartus 功能仿真（实验报告素材）

本目录保存问题 4 拼图游戏的四组关键功能仿真。仿真器为 Quartus II 9.1 自带 Functional Simulator，器件与主工程一致，均为 `EPM1270T144C5`。

在 PowerShell 中运行 `./run_all.ps1` 可重新生成四组 VCD 并执行全部断言。脚本会优先从 `PATH` 查找 Quartus；若未配置，可使用 `./run_all.ps1 -QuartusBin "D:\\path\\to\\quartus\\bin64"`。`verify_results.js` 只读取已提交的 `results/*.vcd`，因此克隆仓库后可直接运行 `node verify_results.js` 复核结果。

## 仿真覆盖

1. `game_ctrl`：上电自检、待机、START、5 秒预览、三级游戏时间装载以及最终胜利状态。
2. `score_ctrl`：合法操作计步/扣分、每秒扣分、同周期双重扣分、关卡完成屏蔽计时扣分、重新开始清零。
3. `piece_core`：90° 旋转、合法移动、边界拒绝、拼图片碰撞拒绝以及目标位置锁定。
4. `layout_loader`：LFSR 在每次进入预览状态时选择布局；第三级同时随机选择目标图案及初始方向。

为了缩短状态机仿真时间，`ce_1s` 由测试向量直接产生加速脉冲；它在真实系统中仍由 50 MHz 时钟分频得到，因此状态转移逻辑没有改变。

## 报告用图片

以下图片均为 Quartus II 9.1 仿真窗口的完整原始截图，只在软件内执行了 `Fit in Window` 并展开信号名称栏；没有裁剪、标注、重绘或其他二次加工：

- `../figures/quartus_raw_sim_game_ctrl.png`
- `../figures/quartus_raw_sim_score_ctrl.png`
- `../figures/quartus_raw_sim_piece_core_actions.png`
- `../figures/quartus_raw_sim_piece_core_color.png`
- `../figures/quartus_raw_sim_layout_loader.png`

目录中原有的 SVG 波形仅作为开发阶段的辅助分析图，不用于实验报告插图。

## 复核结果

运行 `node verify_results.js` 可从 Quartus 导出的 VCD 重新检查关键时刻。当前结果为全部通过：

- 三级游戏时间分别为 30 s、40 s、50 s，最后进入 WIN；
- 分数变化为 99 → 98 → 97 → 95，重新开始后恢复 99；
- 选择键使当前拼片按 1→2→3→1 循环；
- 合法旋转/右移产生接受脉冲，越界/碰撞不产生接受脉冲；
- 目标位确认产生锁定脉冲，锁定前后红/绿通道由绿色变为黄色；
- 第三级仿真先后选中图案 2 和图案 1，并装载不同布局与初始方向。
