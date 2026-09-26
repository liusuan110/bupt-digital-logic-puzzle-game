# BUPT 数字逻辑课程设计：8×8 双色点阵拼图游戏

本仓库是北京邮电大学“数字电路与逻辑设计实验（下）”题目 4 的完整 Quartus II 工程。系统运行在 MAX II `EPM1270T144C5` 实验板上，使用 4×4 矩阵键盘操作，在 8×8 双色点阵上完成拼图片选择、平移、旋转、碰撞检测和目标锁定，并由 8 位数码管显示关卡、布局、倒计时、步数和得分。

## 最终功能

- 50 MHz 单时钟设计，扫描和计时均由时钟使能驱动；
- 上电自检、待机、5 秒预览、游戏、胜利、失败六种状态；
- 三关连续游戏，限时分别为 30 s、40 s、50 s；
- 拼图片循环选择、上下左右移动、顺时针 90° 旋转；
- 逐像素边界检查和拼图片碰撞检查，非法操作不改变状态；
- 仅在拼图片到达自己的目标位置且方向正确时允许确认锁定；
- 未选择拼片显示红色，当前选择显示绿色，锁定后红绿叠加显示黄色；
- 8 位 LFSR 在每次进入预览时选择经过离线验证的可解局面；
- 第一、二关各有 8 种随机初始布局；第三关随机选择两种目标图案，每种图案各有 4 种布局，并载入对应的随机初始方向；
- 成功平移或旋转计 1 步并扣 1 分，游戏中每秒再扣 1 分，得分最低为 0；
- 成功移动、正确锁定、过关、胜利和失败使用不同蜂鸣器节奏；
- 已通过 Quartus II 9.1 全编译及四组关键功能仿真。

三关内容如下：

| 关卡 | 目标图案 | 拼图片数 | 初始局面 | 游戏时间 |
| --- | --- | ---: | --- | ---: |
| 1 | 3×4 实心矩形 | 3 | 8 种可解布局，方向固定 | 30 s |
| 2 | 4×4 空心方框 | 4 | 8 种可解布局，方向固定 | 40 s |
| 3 | 6×2 实心矩形或紧凑十字形 | 4 | 每种图案 4 种可解布局，含初始旋转方向 | 50 s |

布局选择是确定性的伪随机过程，不是硬件真随机。LFSR 的周期为 255；连续两局出现相同编号属于正常情况。

## 操作与显示

### 键盘映射

| 按键 | 功能 |
| ---: | --- |
| `7` | 从待机开始；在预览、游戏、胜利或失败状态重新开始第一关，并清零步数、恢复 99 分 |
| `5` | 在尚未锁定的拼图片之间循环选择 |
| `8` / `2` | 上移 / 下移 |
| `4` / `6` | 左移 / 右移 |
| `0` | 以拼片包围框左上角为基准，顺时针旋转 90° |
| `9` | 在目标位置确认并锁定当前拼片 |

越界、碰撞和错误确认均会被忽略，不计步、不扣移动分，也不播放移动或锁定音效。成功旋转与成功平移一样计 1 步。

### 数码管映射

`DISP7` 为最左位，`DISP0` 为最右位。

| 状态 | 显示内容 |
| --- | --- |
| 预览 | `DISP7`：预览剩余秒数；`DISP6`：布局编号；`DISP5`：图案编号；`DISP0`：关卡 |
| 游戏 | `DISP7`：当前拼片；`DISP6`：布局编号；`DISP5`：图案编号；`DISP4~3`：剩余时间；`DISP2~1`：累计步数；`DISP0`：关卡 |
| 胜利/失败 | `DISP7~6`：得分；`DISP3~2`：累计步数；`DISP0`：当前关卡 |

第一、二关的图案编号固定为 1；第三关为 1 或 2。第一、二关的布局编号为 1～8，第三关为 1～4。显示步数到 99 后保持 99，但后续成功移动仍继续扣分。

## 工程结构

| 文件 | 作用 |
| --- | --- |
| `puzzle_game_top.vhd` | 顶层连接、状态相关显示和输出关断 |
| `game_ctrl.vhd` | 六状态游戏流程、三级倒计时与关卡切换 |
| `layout_loader.vhd` | LFSR、目标图案、可解布局和初始方向装载 |
| `piece_core.vhd` | 选择、平移、旋转、碰撞、锁定、完成判断和点阵行数据 |
| `score_ctrl.vhd` | 累计步数和 99 分递减评分 |
| `buzzer_ctrl.vhd` | 五类事件音效 |
| `keypad_ctrl.vhd` | 4×4 键盘扫描、消抖和单次按键事件 |
| `matrix_driver.vhd` | 8×8 双色点阵逐行扫描 |
| `seg_driver.vhd` | 8 位数码管动态扫描 |
| `tick_gen.vhd` | 500 us、1 ms、1 s 时钟使能及闪烁信号 |
| `puzzle_game.qpf` / `puzzle_game.qsf` | Quartus 工程、器件、源文件和引脚约束 |

## LaTeX 课程材料

- [`output/pdf/题目4实际设计方案.pdf`](output/pdf/题目4实际设计方案.pdf)：12 页实际设计方案，包含系统结构、核心算法、资源时序，以及 5 张去除鼠标干扰并叠加黑色判读标记的 Quartus 波形图；
- [`output/pdf/题目4上板验收答辩速查表.pdf`](output/pdf/题目4上板验收答辩速查表.pdf)：3 页上板步骤、A01--A20 验收表与答辩短答；
- LaTeX 源码位于 [`deliverables/latex/`](deliverables/latex/)，使用 XeLaTeX 编译。

仓库不提交 Word 工作稿；仿真插图以 Quartus 原始完整窗口 PNG 为证据底图，不使用重绘波形代替软件界面。正文仅采用去除鼠标遮挡的展示副本，并明确披露修复范围与矢量注解。

## 编译结果

最终工程使用 Quartus II 64-Bit 9.1 Build 222（2009-10-21）完成 Full Compilation：

| 项目 | 结果 |
| --- | --- |
| 顶层实体 | `puzzle_game_top` |
| 目标器件 | `EPM1270T144C5` |
| 编译状态 | 成功，0 errors，3 warnings |
| 逻辑单元 | 1,214 / 1,270（96%） |
| 引脚 | 51 / 116（44%） |
| 目标时钟 | 50.00 MHz |
| 最慢模型 Fmax | 56.22 MHz |
| Setup slack | 2.212 ns |
| Hold slack | 1.658 ns |
| Failed paths | 0 |

编译警告中，`seg_o[7]` 固定为低电平是因为小数点未使用；另有 Quartus 9.1 Classic Timing Analyzer 的旧式时钟识别警告。现有报告仍给出 56.22 MHz 的寄存器到寄存器 Fmax，满足板载 50 MHz 要求。

最终下载文件为 [`puzzle_game_core.pof`](puzzle_game_core.pof)，SHA-256：

```text
F58C6AC75B128078F839ED9007BF4A5EAA8B1803F147A584B098D99A267DD172
```

`puzzle_game.pof` 是同一次最终编译得到的同内容副本，哈希相同。

## 仿真与复核

仓库已经提交四组 Quartus Functional Simulator 导出的结果到 `simulation/results/*.vcd`。它们不依赖被忽略的 Quartus `db/` 目录，因此新克隆仓库后，只要安装 Node.js，即可直接复核：

```powershell
cd simulation
node .\verify_results.js
```

断言覆盖：

- 三级状态切换、5 秒预览、30/40/50 秒装载和最终胜利；
- 计步、每秒扣分、同周期双重扣分及重新开始复位；
- 拼图片选择、合法旋转/移动、边界拒绝、碰撞拒绝、正确锁定和红绿叠加；
- LFSR 布局编号、第三关图案选择和初始方向向量。

还可以在仓库根目录验证全部预置布局确实可解，并检查 LFSR 覆盖：

```powershell
node .\verify_layouts.js
node .\verify_level3.js
```

若本机安装了 Quartus II 9.1，可重新生成测试向量、功能网表、VCD、自动断言和辅助波形：

```powershell
.\simulation\run_all.ps1
```

若 Quartus 未加入 `PATH`：

```powershell
.\simulation\run_all.ps1 -QuartusBin "D:\quartus\QuartusII91\QuartusII91\quartus\bin64"
```

### 原始 Quartus 波形证据

以下均为 Quartus II 9.1 仿真窗口直接保存的完整原始 PNG，没有裁剪、重绘或标注：

- [`figures/quartus_raw_sim_game_ctrl.png`](figures/quartus_raw_sim_game_ctrl.png)：状态机、关卡和倒计时；
- [`figures/quartus_raw_sim_score_ctrl.png`](figures/quartus_raw_sim_score_ctrl.png)：计步与评分；
- [`figures/quartus_raw_sim_piece_core_actions.png`](figures/quartus_raw_sim_piece_core_actions.png)：选择、旋转、移动及非法操作拒绝；
- [`figures/quartus_raw_sim_piece_core_color.png`](figures/quartus_raw_sim_piece_core_color.png)：确认锁定前后的红/绿通道；
- [`figures/quartus_raw_sim_layout_loader.png`](figures/quartus_raw_sim_layout_loader.png)：随机布局、第三关图案和方向装载。

原始文件继续作为可追溯证据保留。实际设计方案使用同目录下对应的 `quartus_clean_sim_*.png` 展示副本：只在鼠标箭头与蓝色光晕覆盖的小区域内恢复背景，技术波形、刻度、信号值及其余界面保持原图；编号和虚线说明由 LaTeX 以黑色矢量层叠加。SVG 文件仅用于开发时快速分析，不作为原始软件截图证据。

## 上板下载与验收

1. 断电检查 50 MHz 时钟、4×4 键盘、双色点阵、数码管和蜂鸣器均按 `puzzle_game.qsf` 连接；将蜂鸣器旁的 `BEEP` 开关拨到 `ON`，音量先调低。
2. 连接 USB-Blaster 和实验板电源，在 Quartus Programmer 的 Hardware Setup 中选择 USB-Blaster。
3. 添加 `puzzle_game_core.pof`，勾选 `Program/Configure`，点击 Start，等待进度达到 100%。
4. 将 `SW7` 先拨到 `OFF` 再拨到 `ON`。`OFF` 会复位并立即关闭点阵、数码管和蜂鸣器输出；`ON` 后执行约 2 秒全亮自检并进入待机。
5. 按 `7` 开始，检查 5 秒目标预览、布局/图案编号及 30 秒第一关倒计时。
6. 依次验证 `5` 选择、方向键移动、`0` 旋转、越界/碰撞拒绝、`9` 正确锁定；锁定颜色应为黄色。
7. 完成三关，检查 30/40/50 秒时限、第三关两种图案与旋转初态、累计步数/得分和各类蜂鸣音效。
8. 再进行一次超时测试，确认进入失败画面；在游戏、胜利和失败状态按 `7`，确认回到第一关预览且步数为 00、得分为 99。

## 已知限制

- 逻辑单元利用率为 96%，余量很小，不建议在当前器件上继续叠加高资源功能；
- 随机性来自固定种子的 8 位 LFSR，适合关卡变化但不具备不可预测性；
- 第三关的方向向量与预验证布局绑定，并非对每块拼片独立均匀抽样；
- 错误确认被忽略，不会直接判负；失败状态目前由倒计时归零触发；
- 旋转基准固定为拼片包围框左上角，不实现几何中心旋转；
- 步数显示上限为 99，超过后显示饱和，但计分逻辑仍继续扣分；
- 工程面向 Quartus II 9.1/MAX II 旧工具链，使用其他版本时应重新核对器件支持、引脚和时序报告。

## 作者

- 姓名：刘稣安
- 学号：2024210879
- 班级：2024211204
