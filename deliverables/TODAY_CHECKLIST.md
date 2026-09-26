# 题目 4 非报告部分收尾清单

## 已完成

- [x] 对照题目 PDF、课程说明和实验板手册复核要求
- [x] 将显示颜色修正为未选红、选中绿、锁定黄
- [x] 对最终源码执行 Full Compilation
- [x] 编译结果：0 errors，3 warnings，1214/1270 LE（96%），51/116 pins（44%）
- [x] 时序结果：Fmax 56.22 MHz，setup slack 2.212 ns，hold slack 1.658 ns，failed paths 0
- [x] 同步最终 `puzzle_game.pof` 与 `puzzle_game_core.pof`，两者 SHA-256 相同
- [x] 重跑四组功能仿真和自动断言，全部通过
- [x] 增加拼图片 `1→2→3→1` 选择循环及锁定前后红/绿通道断言
- [x] 保存 5 张 Quartus II 原始完整界面 PNG；均为真实波形，无裁剪、重绘或标注
- [x] 另存 5 张去鼠标展示副本；仅修复鼠标及蓝色光晕区域，LaTeX 以黑色矢量层叠加判读标记
- [x] 验证 16 个预置可解布局、8 个第三级布局、2 种目标图案及 LFSR 周期
- [x] 使 `simulation/verify_results.js` 直接读取已提交的 `simulation/results/*.vcd`
- [x] 使 `simulation/run_all.ps1` 支持自动查找或显式指定 Quartus 路径
- [x] 更新 README、仿真说明、最终指标、操作映射、限制和上板步骤
- [x] 补齐姓名刘稣安、学号 2024210879、班级 2024211204

## LaTeX 材料

- [x] 完成并编译《题目 4 实际设计方案》LaTeX/PDF（12 页）
- [x] 完成并编译《题目 4 上板验收答辩速查表》LaTeX/PDF（3 页）
- [x] 逐页渲染检查两份 PDF，无溢出、缺字或异常分页
- [x] 原始 PNG 保留作证据；正文引用去鼠标展示副本，并明确披露局部修复与矢量注解范围

## 上板部分（按用户要求暂缓）

- [ ] Programmer 选择 USB-Blaster，加载 `puzzle_game_core.pof` 并达到 100%
- [ ] 按验收速查表完成 A01--A20
- [ ] 记录异常、修改和复测结果
- [ ] 留存 Programmer 100%、自检、待机、游戏、旋转、胜利和失败原始照片

当前 Programmer 检测结果为 `No Hardware`；用户已明确要求先不进行下载烧录。

## 提交前

- [ ] 检查 Git 差异、文件体积和忽略规则
- [ ] 提交并推送 GitHub
- [ ] 在 GitHub 核对远端文件；上板通过后再创建 `final` 标签

实验报告不在本阶段范围内；现有 Word 工作稿只保留在本地且由 `.gitignore` 排除。
