# 答辩幻灯片

最终文件：`../../output/pptx/题目4答辩.pptx`。共 14 页，前 12 页为主讲，最后 2 页用于追问。主讲可按约 6 分钟准备，课程原始要求没有规定页数或陈述时长。

标题、正文、表格和核心流程图均为可编辑对象。三张波形是 2026-10-18 重新仿真的真实 Quartus 截图，沿用正式方案的裁切和事件标注，保留信号、时间轴和 A/B/C 标记。仿真加速参数与覆盖边界写在相应页备注中。

`build_defense_deck.mjs` 为基于 `@oai/artifact-tool` 的作者源码。`assets/` 是实际使用的、已裁切标注的波形资产，来源为 `../latex/quartus_wave_figures_final.tex` 的三个宏；原截图、端口投影和来源清单保留在 `../../figures/quartus_2026-10-18/`，原始 VCD 在 `../../simulation/results/2026-10-18/`。

统一事实依据是 `../../evidence/final_version_facts_2026-10-18.md`。硬件为 2026-10-12 14:25 构建，最终适配 1252/1270 LE，Fmax 51.95 MHz。重新仿真与材料整理日期不作为新的硬件构建日期。用户已确认线下教师演示完成，未填写未经提供的演示日期、教师评价或成绩。

构建需要当前 Codex 捆绑的 Node.js、Python、`@oai/artifact-tool` 和演示文稿检查工具。当前源码默认填写本机捆绑路径；在其他机器执行时，分别设置 `CODEX_PRESENTATION_NODE_MODULES`、`CODEX_PRESENTATION_PYTHON` 和 `CODEX_PRESENTATION_SKILL_DIR`。中文排版使用本机已安装的 Microsoft YaHei。只查看 PPTX 不需要这些依赖。

先用捆绑 Node.js 执行 `build_defense_deck.mjs --render-only`，在仓库的 `tmp/defense_deck/renders/` 逐页检查。确认版式后执行不带 `--render-only` 的命令。每次最终检查在私有目录生成独立修订文件，再逐字节复制到上述正式输出位置；结构、布局、字体、原生表格和重新导入检查的记录保留在私有构建目录。未通过检查时不会替换正式输出。

当前文件只在本地生成，未代为向课程平台提交。旧 Word 答辩速查表为历史稿，不能替代此 PPTX。
