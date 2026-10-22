/**
 * 题目4答辩：可编辑、16:9、黑白学术风格。
 * Author with the bundled @oai/artifact-tool runtime only.
 * Hardware baseline and original evidence are read-only inputs.
 * Usage: bundled-node build_defense_deck.mjs [--render-only]
 * Runtime modules may be set with CODEX_PRESENTATION_NODE_MODULES.
 */
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { createRequire } from 'node:module';
import { createHash } from 'node:crypto';
import { fileURLToPath, pathToFileURL } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const workspaceDir = path.resolve(here, '../..');
const TMP_DIR = path.join(workspaceDir, 'tmp/mac_defense_deck');
const runtimeRoot = path.join(os.homedir(), '.cache/codex-runtimes/codex-primary-runtime/dependencies');
const skillRoot = path.join(os.homedir(), '.codex/plugins/cache/openai-primary-runtime/presentations');
const versions = await fs.readdir(skillRoot);
const skillVersion = versions.sort((a, b) => a.localeCompare(b, undefined, { numeric: true })).at(-1);
const SKILL_DIR = process.env.CODEX_PRESENTATION_SKILL_DIR || path.join(skillRoot, skillVersion, 'skills/presentations');
const RUNTIME_PYTHON = process.env.CODEX_PRESENTATION_PYTHON || path.join(runtimeRoot,
  process.platform === 'win32' ? 'python/python.exe' : 'python/bin/python3');
const modules = process.env.CODEX_PRESENTATION_NODE_MODULES || path.join(runtimeRoot, 'node/node_modules');
process.env.RUNTIME_NODE_MODULES = modules;
const require = createRequire(path.join(modules, '../presentation-loader.cjs'));
const { Presentation, PresentationFile } = await import(pathToFileURL(require.resolve('@oai/artifact-tool')).href);
const { finalizePresentation, resolvePresentationFont } = await import(pathToFileURL(path.join(SKILL_DIR, 'container_tools/artifact_tool_utils.mjs')).href);
const { GlobalFonts } = require('@napi-rs/canvas');
const sharp = require('sharp');
const installedFonts = new Set(GlobalFonts.families.map(f => f.family));
const chosenFont = process.env.CODEX_PRESENTATION_FONT || ['Microsoft YaHei', 'Hiragino Sans GB', 'PingFang SC'].find(f => installedFonts.has(f));
if (!chosenFont) throw new Error('No supported Chinese presentation font installed');
const FONT = resolvePresentationFont({ fontFamily: chosenFont });
const W = 1280, H = 720;
const OUT = path.join(workspaceDir, 'mac_work/output/题目4答辩_Mac修订.pptx');
const buildId = new Date().toISOString().replace(/[^0-9]/g, '');
const VALIDATED = path.join(TMP_DIR, 'finalized', `defense-${buildId}.pptx`);
const RENDERS = path.join(TMP_DIR, 'renders');
const assets = path.join(workspaceDir, 'deliverables/slides/assets');
await fs.mkdir(TMP_DIR, { recursive: true });
await fs.mkdir(RENDERS, { recursive: true });
await fs.mkdir(path.dirname(OUT), { recursive: true });
await fs.mkdir(path.dirname(VALIDATED), { recursive: true });

const deck = Presentation.create({ slideSize: { width: W, height: H } });
const K = '#111111', G = '#555555', WHITE = '#FFFFFF';

function text(slide, content, x, y, w, h, size = 30, options = {}) {
  const s = slide.shapes.add({
    geometry: 'textbox', name: options.name || content.slice(0, 36),
    position: { left: x, top: y, width: w, height: h },
    fill: 'none', line: { fill: 'none', width: 0 },
  });
  s.text = content;
  s.text.style = {
    typeface: options.font || FONT, fontSize: size, color: options.color || K,
    bold: options.bold || false, alignment: options.align || 'left',
    verticalAlignment: options.valign || 'top', autoFit: 'none', wrap: 'square',
    insets: 0, lineSpacing: 1.12,
  };
  return s;
}
function base(title, n, notes = '') {
  const slide = deck.slides.add();
  slide.background.fill = WHITE;
  text(slide, title, 64, 44, 1130, 67, 43, { bold: true, name: 'slide-title' });
  text(slide, String(n).padStart(2, '0'), 1145, 663, 72, 37, 18, { align: 'right', color: G, font: 'Arial', name: 'page-number' });
  slide.speakerNotes.text = notes;
  return slide;
}
function node(slide, label, x, y, w, h = 86, size = 25, geometry = 'rect') {
  const s = slide.shapes.add({ geometry, name: label.replaceAll('\n', ' '),
    position: { left: x, top: y, width: w, height: h }, fill: WHITE,
    line: { style: 'solid', fill: K, width: 1.8 } });
  s.text = label;
  s.text.style = { typeface: FONT, fontSize: size, color: K, bold: false,
    alignment: 'center', verticalAlignment: 'middle', autoFit: 'none',
    wrap: 'square', insets: 5, lineSpacing: 1.04 };
  return s;
}
function connect(slide, a, b, from = 'right', to = 'left', kind = 'straight', dashed = false) {
  return slide.shapes.connect(a, b, { kind, fromSide: from, toSide: to,
    line: { style: dashed ? 'dashed' : 'solid', fill: K, width: 1.8 },
    tail: { type: 'triangle', width: 'sm', length: 'sm' } });
}
// Orthogonal native lines with an arrow only on the last segment.
function polyArrow(slide, points) {
  for (let i = 0; i < points.length - 1; i++) {
    const [x1, y1] = points[i], [x2, y2] = points[i + 1];
    const last = i === points.length - 2;
    const increasing = x1 === x2 ? y2 >= y1 : x2 >= x1;
    slide.shapes.add({ geometry: last ? 'connector' : 'line', kind: 'straight',
      position: { left: Math.min(x1, x2), top: Math.min(y1, y2), width: Math.abs(x2 - x1), height: Math.abs(y2 - y1) },
      line: { style: 'solid', fill: K, width: 1.8 },
      ...(last ? { [increasing ? 'tail' : 'head']: { type: 'triangle', width: 'sm', length: 'sm' } } : {}) });
  }
}
function table(slide, values, x, y, w, h, widths, size = 27) {
  const t = slide.tables.add({ rows: values.length, columns: values[0].length,
    left: x, top: y, width: w, height: h, values, columnWidths: widths });
  t.styleOptions = { headerRow: true, bandedRows: false, firstColumn: false };
  t.borders.assign({ fill: '#A0A0A0', width: 0.8, style: 'solid' });
  const all = t.cells.block({ row: 0, column: 0, rowCount: values.length, columnCount: values[0].length });
  all.assign({ fill: WHITE, margins: { left: 14, right: 12, top: 8, bottom: 8 },
    textStyle: { typeface: FONT, fontSize: size, color: K, verticalAlignment: 'middle' } });
  for (let r = 0; r < values.length; r++) {
    t.rows[r].height = h / values.length;
    for (let c = 0; c < values[0].length; c++) {
      const cell = t.getCell(r, c);
      cell.text.style = { typeface: FONT, fontSize: size, color: K,
        bold: r === 0, verticalAlignment: 'middle', alignment: c === 0 ? 'left' : 'center',
        autoFit: 'none', wrap: 'square' };
      if (r === 0) cell.fill = '#EEEEEE';
    }
  }
  return t;
}
async function image(slide, filename, x, y, w, h, alt) {
  const buf = await fs.readFile(path.join(assets, filename));
  slide.images.add({ blob: buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength),
    contentType: 'image/png', alt, fit: 'contain',
    position: { left: x, top: y, width: w, height: h } });
}
// Screenshot strips are unchanged source pixels. Signal labels and event boxes
// stay editable. The cursor's historical Value-at column is intentionally absent.
const waveLayout = JSON.parse(await fs.readFile(path.join(workspaceDir, 'mac_work/data/wave_panel_layout.json')));
const waveEvidence = JSON.parse(await fs.readFile(path.join(workspaceDir, 'mac_work/data/wave_annotation_evidence.json')));
async function wavePanel(slide, group, cropX, signals, x, y, width, labelWidth = 240) {
  const source = path.join(workspaceDir, 'figures/quartus_2026-10-18', `${group}.png`);
  const bytes = await fs.readFile(source);
  const expected = waveLayout.groups[group].image.sha256.toLowerCase();
  if (createHash('sha256').update(bytes).digest('hex') !== expected) throw new Error(`Wave source hash mismatch: ${group}`);
  const scale = (width - labelWidth) / (cropX[1] - cropX[0]);
  const sourceRows = waveEvidence.groups[group].sourceRowsYRangePx;
  const axis = waveLayout.groups[group].detailPanels[0].timeAxisYRangePx;
  let top = y;
  const rowPositions = {};
  async function strip(range, label) {
    const h = (range[1] - range[0]) * scale;
    const png = await sharp(bytes).extract({left: cropX[0], top: range[0], width: cropX[1] - cropX[0], height: range[1] - range[0]}).png().toBuffer();
    slide.images.add({blob: png.buffer.slice(png.byteOffset, png.byteOffset + png.byteLength), contentType: 'image/png', fit: 'contain',
      alt: `${group} 原截图裁取 ${label}，横向范围 ${cropX.join('–')} 像素`,
      position: {left: x + labelWidth, top, width: width - labelWidth, height: h}});
    if (label !== '时间轴') text(slide, label, x, top + (h - 29) / 2, labelWidth - 15, 32, 21);
    rowPositions[label] = {top, height: h};
    top += h + 5;
  }
  await strip(axis, '时间轴');
  for (const signal of signals) await strip(sourceRows[signal], signal);
  return {x: px => x + labelWidth + (px - cropX[0]) * scale, rows: rowPositions, bottom: top, scale};
}
function eventBox(slide, panel, rawX, rowName, halfWidth = 8) {
  const row = panel.rows[rowName];
  slide.shapes.add({geometry: 'rect', name: `事件 ${rowName}`, position: {
    left: panel.x(rawX - halfWidth), top: row.top + 1,
    width: halfWidth * 2 * panel.scale, height: row.height - 2},
    fill: 'none', line: {fill: K, width: 1.5, style: 'solid'}});
}
const facts = '来源：evidence/final_version_facts_2026-10-18.md；deliverables/latex/actual_design_scheme.tex。';

// 1. Minimal title. All title text stays editable.
{
  const s = deck.slides.add(); s.background.fill = WHITE;
  text(s, '简易拼图游戏', 74, 188, 1100, 103, 76, { bold: true, name: 'cover-title' });
  text(s, '题目 4   课程实验答辩', 78, 315, 1100, 58, 35);
  text(s, '数字电路与逻辑设计实验（下）', 78, 420, 1080, 48, 28, { color: G });
  text(s, '刘稣安   2024210879   2024211204', 78, 508, 1080, 44, 26, { color: G });
  s.speakerNotes.text = '建议总陈述时长约 6 分钟，前 12 页为主讲，第 13—14 页为追问备份。介绍器件平台和三级拼图任务。硬件基线为 2026-10-12 14:25:18，材料整理日期为 2026-10-22。' + facts;
}
// 2. Task, level limits, exact gameplay.
{
  const s = base('任务与交互', 2, '先预览目标，再选择、移动、旋转、确认拼片。每关均有完整 5 秒预览。关卡 1、2 完成后自动进入下一关预览，第 3 关完成进入 WIN。' + facts + ' 原始要求：requirements/。');
  text(s, '8×8 双色点阵，三级限时拼图', 66, 142, 1144, 57, 37, { bold: true });
  table(s, [['关卡', '目标图案', '拼片数', '预览', '操作限时'], ['第 1 关', '3×4 实心矩形', '3', '5 秒', '30 秒'],
    ['第 2 关', '4×4 空心方框', '4', '5 秒', '40 秒'], ['第 3 关', '6×2 矩形／紧凑十字', '4', '5 秒', '50 秒']],
    66, 224, 1144, 280, [138, 428, 166, 166, 246], 25);
  text(s, '选择拼片      移动／旋转      确认锁定', 67, 552, 1130, 53, 31);
  text(s, '第 3 关扩展矩形／十字两类目标，START 可重新开始', 67, 610, 1110, 34, 25, { color: G });
}
// 3. Native editable system diagram.
{
  const s = base('核心控制与数据通路', 3, '本页是核心通路，外围驱动、音效和公共使能扇出省略。完整总体框图见 figures/system_architecture_current.svg。顶层使用一个 50 MHz 主时钟，SW7 为复位与输出门控。tick_gen 产生扫描和自检使能，game_ctrl 独立维护重装游戏秒相位。game_ctrl 的 ce_game_1s 同时送倒计时和 score_ctrl。布局在进入预览时锁存，拼片在进入 PLAY 时加载。piece_core 的 level_complete 和 wrong_confirm 反馈给 game_ctrl。' + facts + ' 代码：puzzle_game_top.vhd、tick_gen.vhd、game_ctrl.vhd、layout_loader.vhd、piece_core.vhd、goal_solutions_pkg.vhd、score_ctrl.vhd、buzzer_ctrl.vhd。');
  const keys = node(s, '按键\nkeypad_ctrl', 64, 210, 300, 86);
  const game = node(s, '状态与计时\ngame_ctrl', 485, 210, 310, 86);
  const layout = node(s, '可解初态\nlayout_loader', 905, 210, 310, 86);
  const rom = node(s, '目标解常量包\ngoal_solutions_pkg', 64, 445, 300, 100, 23);
  const piece = node(s, '拼片／多解确认\npiece_core', 485, 445, 310, 100);
  const score = node(s, '步数／评分\nscore_ctrl', 905, 445, 310, 100);
  connect(s, keys, game);
  polyArrow(s, [[214, 296], [214, 351], [430, 351], [430, 465], [485, 465]]);
  connect(s, game, layout);
  connect(s, rom, piece);
  polyArrow(s, [[1060, 296], [1060, 360], [750, 360], [750, 445]]);
  polyArrow(s, [[600, 296], [600, 445]]);
  polyArrow(s, [[690, 445], [690, 296]]);
  connect(s, piece, score);
  text(s, '50 MHz 单主时钟，SW7 复位与门控', 66, 125, 1120, 35, 25, { color: G });
  polyArrow(s, [[640, 210], [640, 182], [1235, 182], [1235, 590], [1060, 590], [1060, 545]]);
  text(s, 'ce_game_1s', 888, 144, 320, 31, 22);
  text(s, '动作／完成', 800, 452, 102, 31, 18);
  text(s, '状态／关卡', 456, 366, 140, 33, 20);
  text(s, '完成／错误', 697, 313, 160, 33, 20);
  text(s, '布局／方向／图案', 914, 369, 300, 34, 22);

  text(s, '外围：tick_gen、buzzer_ctrl、matrix_driver、seg_driver', 66, 621, 1135, 32, 23, { color: G });
}
// 4. Native state diagram. Diagram is intentionally concise.
{
  const s = base('六状态控制', 4, '上电复位进入 SELF_TEST，自检两个 1 秒使能后进入 STANDBY。START 除自检外均可回到第 1 关 PREVIEW。PREVIEW 满 5 秒进入 PLAY。第 1、2 关成功直接进入下一关 PREVIEW，第 3 关成功进入 WIN。失败或超时进入 LOSE。PLAY 中完成信号优先于失败和秒到时。来源：game_ctrl.vhd。');
  const a = node(s, 'SELF_TEST\n自检', 64, 194, 235, 91, 25);
  const b = node(s, 'STANDBY\n待机', 370, 194, 235, 91, 25);
  const c = node(s, 'PREVIEW\n预览', 676, 194, 235, 91, 25);
  const d = node(s, 'PLAY\n操作', 982, 194, 235, 91, 25);
  const e = node(s, 'WIN', 982, 468, 235, 82, 28);
  const f = node(s, 'LOSE', 676, 468, 235, 82, 28);
  connect(s, a, b); connect(s, b, c); connect(s, c, d);
  text(s, '自检完成', 298, 149, 100, 28, 20, { align: 'center' });
  text(s, 'START', 605, 149, 72, 28, 20, { align: 'center' });
  text(s, '5 秒', 913, 149, 68, 28, 20, { align: 'center' });
  polyArrow(s, [[1170, 285], [1170, 468]]);
  polyArrow(s, [[1080, 285], [1080, 408], [794, 408], [794, 468]]);
  text(s, '第3关\n完成', 1090, 348, 72, 68, 22);
  text(s, '失败／超时', 780, 366, 191, 33, 22);
  polyArrow(s, [[1015, 285], [1015, 320], [794, 320], [794, 285]]);
  text(s, '第 1、2 关完成', 816, 329, 231, 36, 23, { align: 'center' });
  text(s, 'START：除自检外，重新进入第 1 关预览', 66, 594, 1120, 48, 28, { bold: true });
}
// 5. Native movement / confirmation paths.
{
  const s = base('拼片操作与确认', 5, '合法移动和旋转才产生 move_accepted 脉冲，才累计步数。越界和碰撞操作忽略。确认时维护仍可完成的几何前缀，可兼容任一目标完整解时锁定拼片，否则 level_failed。这里证明几何可完成，不保证剩余拼片有无障碍移动路线。来源：piece_core.vhd、goal_solutions_pkg.vhd、score_ctrl.vhd。');
  text(s, '移动／旋转', 70, 133, 500, 47, 30, { bold: true });
  text(s, '确认锁定', 714, 133, 490, 47, 30, { bold: true });
  const a = node(s, '产生候选位置', 71, 214, 270, 75, 26);
  const b = node(s, '边界／碰撞合法？', 71, 345, 270, 98, 24, 'diamond');
  const c = node(s, '更新位置并计步', 71, 516, 270, 76, 25);
  const no = node(s, '忽略本次操作', 397, 357, 235, 76, 25);
  connect(s, a, b, 'bottom', 'top'); connect(s, b, c, 'bottom', 'top'); connect(s, b, no);
  text(s, '是', 191, 463, 45, 28, 21); text(s, '否', 352, 358, 37, 28, 21);
  const x = node(s, '仍兼容完整目标解？', 738, 214, 286, 116, 23, 'diamond');
  const y = node(s, '锁定拼片', 714, 423, 218, 75, 26);
  const z = node(s, '本局失败', 991, 423, 218, 75, 26);
  connect(s, x, y, 'bottom', 'top', 'elbow'); connect(s, x, z, 'right', 'top', 'elbow');
  text(s, '是', 770, 367, 45, 28, 21); text(s, '否', 1080, 367, 45, 28, 21);
  text(s, '最后一片锁定后，完成当前关卡', 712, 552, 500, 77, 28);
}
// 6. Genuine cropped waveform, exact preview timer.
{
  const s = base('完整预览与共享游戏秒', 6, 'A：1990 ns START 后进入预览，B：11990 ns 进入 PLAY 并装载 30。两点相隔 500 个 50 MHz 输入时钟。DUT G_CLK_HZ=100，因此是 5 个缩参数逻辑秒，不是实物秒长的测量。硬件参数仍为 50000000。START 和关卡切换重装 second_phase。来源：game_ctrl.vhd、puzzle_game_top.vhd、figures/quartus_2026-10-18/preview.png、waveform_sources.json、deliverables/latex/quartus_wave_figures_final.tex。');
  text(s, '重启和换关都从完整秒开始', 66, 122, 1136, 44, 31, { bold: true });
  const p = await wavePanel(s, 'preview', [1085, 1726],
    ['state_o', 'time_tens_o', 'time_ones_o', 'ce_game_1s_o', 'score_ones_o'], 66, 200, 1146);
  eventBox(s, p, 1138.25, 'state_o'); eventBox(s, p, 1642.25, 'time_tens_o');
  text(s, 'A  1990 ns，进入预览', 66, 526, 570, 43, 27, {bold: true});
  text(s, 'B  11990 ns，进入 PLAY', 658, 526, 555, 43, 27, {bold: true});
  text(s, '相隔 500 时钟，完整 5 个逻辑秒', 66, 582, 1136, 43, 29);
  text(s, '原截图选行裁取，BCD 读数。缩参数验证，硬件每秒为 50000000 时钟', 66, 632, 1136, 33, 21, { color: G });
  s.speakerNotes.text += '\n图中只选取状态、BCD倒计时、游戏秒与评分个位，并保持各原信号像素和时间轴的统一横向缩放。去掉Value-at游标快照列，避免将16.48 ns处的快照误当事件值。黑框分别定位预览入口与装载30的十位变化。来源：mac_work/data/wave_panel_layout.json、wave_annotation_evidence.json。';
}
// 7. Multiple-solution design + actual waveform.
{
  const s = base('多解确认', 7, '硬件不只比较一个固定答案，而是维护与已锁定拼片相容的完整目标解。共 216 个带编号和朝向的验证解；449 用例包含 432 正例、17 反例。68 是压缩 ROM 的解与槽位索引对条目，不能称 68 个不同姿态。A 1010 ns 首次锁定，B 3490 ns 第三次锁定并完成。来源：goal_solutions_pkg.vhd、piece_core.vhd、verify_goal_solutions.js、simulation/results/2026-10-18/multisolution_verification.json、figures/quartus_2026-10-18/multisolution.png。');
  text(s, 'A  1010 ns，首次锁定', 66, 130, 1148, 42, 29, { bold: true });
  const a = await wavePanel(s, 'multisolution', [1076, 1527],
    ['lock_accepted_o', 'level_complete_o'], 66, 176, 1146, 290);
  eventBox(s, a, 1266, 'lock_accepted_o');
  text(s, 'B  3490 ns，第三次锁定并完成', 66, 363, 1148, 42, 29, { bold: true });
  const b = await wavePanel(s, 'multisolution', [1678, 2040],
    ['lock_accepted_o', 'level_complete_o'], 66, 407, 1146, 290);
  eventBox(s, b, 1856, 'lock_accepted_o'); eventBox(s, b, 1856, 'level_complete_o');
  text(s, '216 个编号／朝向解，449 个验证用例', 66, 636, 1136, 35, 25, { bold: true });
  s.speakerNotes.text += '\n两窗选取同一组原始截图中的锁定与完成行。每窗保留原时间轴，统一缩放本窗全部信号，不重画波形。lock_accepted_o是20ns单周期脉冲，level_complete_o在完成后保持为1，不能称二者均为单周期脉冲。错误确认为0的证据仍保留在原VCD及报告。';
}
// 8. Piece-specific verification, independent test segments.
{
  const s = base('拼片功能仿真', 8, '这张图截取多个独立测试场景，不能称为单局连续操作。A 1570 ns 为合法动作，B 2270 ns 错误确认，C 9770 ns 正确锁定。测试时钟 50 MHz，20 ns 脉冲。来源：simulation/results/2026-10-18/；figures/quartus_2026-10-18/piece.png；waveform_sources.json；deliverables/latex/quartus_wave_figures_final.tex。');
  text(s, 'A  合法动作，1570 ns', 66, 168, 430, 42, 28, { bold: true });
  const a = await wavePanel(s, 'piece', [1136, 1507], ['move_accepted_o'], 66, 165, 1146, 420);
  eventBox(s, a, 1226, 'move_accepted_o');
  text(s, 'B  错误确认，2270 ns', 66, 325, 430, 42, 28, { bold: true });
  const b = await wavePanel(s, 'piece', [1136, 1507], ['wrong_confirm_o'], 66, 322, 1146, 420);
  eventBox(s, b, 1330, 'wrong_confirm_o');
  text(s, 'C  正确锁定，9770 ns', 66, 482, 430, 42, 28, { bold: true });
  const c = await wavePanel(s, 'piece', [2178, 2557], ['lock_accepted_o'], 66, 479, 1146, 420);
  eventBox(s, c, 2448, 'lock_accepted_o');
  text(s, '原截图选行裁取。50 MHz 功能仿真，三个事件来自独立测试场景', 66, 642, 1136, 34, 22, { color: G });
  s.speakerNotes.text += '\n三个窗口仅放大相应输出和原时间轴。黑框定位20ns脉冲，各窗采用一致的内部横向缩放，未改动任何波形像素。波形源与裁切依据见 mac_work/data/wave_panel_layout.json、wave_annotation_evidence.json。';
}
// 9. Native display table. No synthetic GUI/hardware photo.
{
  const s = base('显示规则', 9, '数码管最终版本为按阶段消隐。PREVIEW 只显示 DISP7 和 DISP0；PLAY 只显示 DISP4、3 和 DISP0；WIN/LOSE 显示 DISP7、6 得分，DISP3、2 步数，DISP0 关卡。内部步数和评分仍然保留。PLAY 入场无选中全红，选中绿色，锁定黄色。来源：puzzle_game_top.vhd。');
  table(s, [['阶段', '数码管内容', '其他位'],
    ['PREVIEW', 'DISP7 预览倒计时\nDISP0 关卡', '消隐'],
    ['PLAY', 'DISP4–3 剩余时间\nDISP0 关卡', '消隐'],
    ['WIN／LOSE', 'DISP7–6 得分\nDISP3–2 步数，DISP0 关卡', '消隐']],
    66, 152, 1146, 370, [235, 690, 221], 27);
  text(s, '点阵颜色：未选中红色，选中绿色，锁定黄色', 66, 565, 1140, 51, 29, { bold: true });
  text(s, 'PLAY 阶段内部计步与计分，结局显示累计结果', 66, 622, 1140, 33, 24, { color: G });
}
// 10. Native reproducible verification table.
{
  const s = base('验证覆盖', 10, '同源回归实际执行时间为 2026-10-18 23:45:49—23:52:33。六模块、多解、共享时基、UI、预览显示均通过。专项使用缩参数功能仿真，不能扩大为键盘到三级 WIN 的完整整机穷举。来源：evidence/simulation_rerun_2026-10-18.json，simulation/results/2026-10-18/，evidence/simulation_rerun_2026-10-18_reports/。');
  table(s, [['测试范围', '数量', '结果'],
    ['模块回归', '6 组', 'PASS'],
    ['多解确认', '449 用例', 'PASS'],
    ['共享时基', '400016 逐周期断言', 'PASS'],
    ['交互 UI', '9 用例', 'PASS'],
    ['预览／显示', '136 用例', 'PASS']],
    66, 147, 1146, 426, [430, 480, 236], 28);
  text(s, '2026-10-18 同源重新仿真，原始 VCD 和日志完整保留', 66, 613, 1136, 38, 24, { color: G });
}
// 11. Fitted result distinct from synthesis estimate, honest board evidence.
{
  const s = base('实现结果与上板验证', 11, '最终 Full Compilation 为 2026-10-12 14:25:18，0 errors、2 warnings。最终适配 1252 LE，综合估算 1276 LE，不可混淆。Fmax 51.95 MHz 对应周期 19.248 ns，内部 50 MHz 约束，setup +0.752 ns、hold +1.382 ns、failed paths 0。外部 I/O 延迟未约束。PV 和独立 V 均成功，用户记录三关手工检查正常并确认已线下向老师演示，未提供演示具体日期或照片。' + facts + ' 原始编译归档：evidence/final_build_2026-10-12/；最终 POF SHA256 AC82935AFC1C3D957AE3EA0A15F98C064D2A016B12A7FC8BDFAA82DE73933B01。');
  text(s, '1252 / 1270 LE', 66, 141, 600, 75, 51, { bold: true });
  text(s, '51.95 MHz', 725, 141, 490, 75, 51, { bold: true });
  text(s, '最终适配占用，剩余 18 LE', 68, 229, 580, 37, 25, { color: G });
  text(s, '内部主时钟约束 50 MHz', 727, 229, 480, 37, 25, { color: G });
  table(s, [['检查', '结果'], ['编译', '0 errors，2 warnings'],
    ['setup／hold slack', '+0.752 ns／+1.382 ns'], ['下载和独立校验', '均成功'],
    ['三关手动测试', '正常，已线下演示']],
    66, 302, 1146, 298, [470, 676], 27);
  text(s, 'MAX II EPM1270T144C5，硬件基线 2026-10-12 14:25', 66, 626, 1100, 31, 23, { color: G });
}
// 12. Ending, factual and concise.
{
  const s = base('实验结论', 12, '主讲收束。三级拼图功能、完整预览、多解确认、评分显示均按当前代码实现，仿真和上板证据已有归档。当前硬件只剩 18 LE，新增功能先评估资源。老师演示完成来自用户确认，不推断评分或评语。' + facts);
  text(s, '三级功能完成，已线下演示', 66, 186, 1146, 77, 52, { bold: true });
  text(s, '独立重装秒相位，倒计时与扣分同拍', 70, 337, 1135, 56, 34);
  text(s, '兼容多解的锁定判断，避免绑定唯一答案', 70, 424, 1135, 56, 34);
  text(s, '资源余量 18 LE，后续扩展需先评估适配结果', 70, 536, 1135, 45, 29, { color: G });
}
// 13. Backup, editable key mapping and score.
{
  const s = base('备份：按键与评分', 13, 'START 可在 PREVIEW、PLAY、WIN、LOSE 和 STANDBY 重新开始，自检期间不响应。实际板面 KEY2 上移、KEY4 下移，以 keypad_ctrl 译码后的功能码为准。评分初值 99、步数初值 00。PLAY 合法移动或旋转增加一步、扣 1 分；ce_game_1s 有效且 level_complete 为 0 时再扣 1 分。两项条件同拍成立累计扣 2 分；本关完成事件同拍时免除该次秒扣分。步数饱和 99，分数下限 00，START 重置。来源：puzzle_game_pkg.vhd、keypad_ctrl.vhd、score_ctrl.vhd、puzzle_game_top.vhd。');
  table(s, [['译码键', '功能', '译码键', '功能'], ['7', '开始／重启', '5', '选择'],
    ['2／8', '上／下', '4／6', '左／右'], ['0', '顺时针旋转', '9', '确认']],
    66, 148, 1146, 273, [225, 348, 225, 348], 28);
  text(s, '初始 99 分，合法动作扣 1 分，未完成时每秒再扣 1 分', 66, 465, 1140, 49, 28, { bold: true });
  text(s, '动作与计时扣分叠加，最低 0 分，START 重置', 66, 535, 1140, 48, 28);
  text(s, '板面 KEY2 上移、KEY4 下移，以功能译码为准', 66, 615, 1120, 37, 24, { color: G });
}
// 14. Backup: likely oral questions and validation boundaries.
{
  const s = base('备份：验证边界与设计取舍', 14, '供随机模块追问时使用。随机性来自 8 位固定种子 LFSR 和可解 ROM，布局与方向绑定，不是独立均匀随机旋转。确认判断维护几何可完成的前缀，不保证任意剩余拼片的无障碍移动路线。多解硬件验证涵盖全部编号解的正序和倒序两种锁定顺序，不是全部锁定顺序穷举。外部 I/O 延迟未约束，内部时序结果不能替代板端完整电气时序验证。来源：evidence/final_version_facts_2026-10-18.md、verify_goal_solutions.js、layout_loader.vhd、piece_core.vhd。');
  table(s, [['问题', '本实验口径'],
    ['随机初态', '固定种子 LFSR，选择可解 ROM 布局'],
    ['多解确认', '几何前缀仍可完成，允许不同完整答案'],
    ['仿真时间', '缩参数逻辑秒，硬件保持 50 MHz'],
    ['覆盖范围', '模块及专项回归，配合三关上板手测']],
    66, 150, 1146, 380, [295, 851], 27);
  text(s, '内部时序满足 50 MHz 约束，外部 I/O 延迟未约束', 66, 583, 1140, 46, 29, { color: G });
}

const oralNotes = [
  "老师好，我介绍的题目是简易拼图游戏。系统在 MAX II 实验板上运行，用双色点阵显示图案，用矩阵键盘操作。下面重点说明拼片判断、计时方法以及验证结果。",
  "游戏共三关，每关先预览五秒，再进入操作。前两关分别使用三片和四片，限时三十秒和四十秒。第三关限时五十秒，目标有矩形和紧凑十字两种。玩家通过选择、移动、旋转和确认完成拼图。",
  "所有模块使用同一个五十兆赫时钟，以使能控制更新。状态控制器负责流程和可重装游戏秒，拼片核心负责动作与目标确认。评分同时接收游戏秒和合法动作，因此计时与按秒扣分在同一时钟沿更新。",
  "流程包括自检、待机、预览、游戏、胜利和失败六个状态。前两关完成后自动进入下一关预览。错误确认或超时进入失败，开始键可以重新回到第一关并恢复计时与评分。",
  "一次移动或旋转先形成候选位置，再检查边界和其他拼片。只有检查全部通过才更新状态并产生合法动作事件。非法动作保持原状，也不计步和扣移动分。",
  "这里的重点是预览时间的起点。自由运行秒脉冲可能使第一次间隔不足一秒，所以开始和换关时都重装秒相位。波形中五百个输入时钟对应五个缩参数逻辑秒，硬件仍按每秒五千万拍运行。",
  "多解确认会保留与已锁定结果兼容的完整目标解。只有兼容集合非空才允许锁定。A 是首次锁定，B 是第三次锁定并完成。黑框对应原始波形事件。锁定输出是单周期脉冲，完成输出则保持为一。",
  "这张波形包含不同测试场景。A 是合法动作，B 是错误确认，C 是正确锁定。它们检验不同事件的输出条件，不能把这张拼接展示窗口理解为一局连续操作。",
  "显示按阶段保留必要字段。预览显示剩余预览秒数和关卡，游戏显示剩余时间和关卡，结局显示分数和累计步数。点阵以红、绿、黄分别表示未选中、选中和已锁定。",
  "十月十八日重新运行了模块及专项回归。多解四百四十九例、共享时基四十万零十六个断言，以及预览和显示专项均通过。这些测试有各自激励与缩时参数，覆盖范围以本页和备注为准。",
  "最终硬件采用十月十二日十四点二十五分的构建，适配占一千二百五十二个逻辑单元，还剩十八个。已约束内部路径满足五十兆赫要求，外部输入输出延迟没有完整约束。最终镜像完成写入和独立校验，三关手工检查正常。",
  "本实验完成三级拼图、完整预览、多解确认和评分显示，并已线下演示。实现上的主要收获是用明确事件连接模块，以及用独立测试检查规则。后续扩展前需要先评估十八个逻辑单元的余量。"
];
for (let i = 0; i < oralNotes.length; i++) {
  const slide = deck.slides.items[i];
  slide.speakerNotes.text = oralNotes[i] + "\n\n技术细节与来源：\n" + slide.speakerNotes.text;
}

// Write review evidence in the private build directory, never the output dir.
for (const [index, slide] of deck.slides.items.entries()) {
  const stem = `slide-${String(index + 1).padStart(2, '0')}`;
  const preview = await deck.export({ slide, format: 'png', scale: 1.25 });
  await fs.writeFile(path.join(RENDERS, `${stem}.png`), new Uint8Array(await preview.arrayBuffer()));
  const layout = await slide.export({ format: 'layout' });
  await fs.writeFile(path.join(TMP_DIR, `${stem}.layout.json`), await layout.text());
  console.log(`Rendered ${stem}`);
}
await fs.writeFile(path.join(TMP_DIR, 'presentation.proto.json'), JSON.stringify(deck.toProto()));
const candidatePath = path.join(TMP_DIR, 'candidate.pptx');
await (await PresentationFile.exportPptx(deck)).save(candidatePath);
if (!process.argv.includes('--render-only')) {
  const result = await finalizePresentation({
    workspaceDir, candidatePath, finalPath: VALIDATED, pythonExecutable: RUNTIME_PYTHON,
    integrityValidatorPath: path.join(SKILL_DIR, 'container_tools/inspect_presentation_package_integrity.py'),
    layoutValidatorPath: path.join(SKILL_DIR, 'container_tools/inspect_presentation_layout_geometry.py'),
    layoutArgs: ['--expected-slide-size-emu', '12192000,6858000', '--validate-bullet-geometry', '--validate-heading-fit',
      '--require-native-table-slide', '2', '--require-native-table-slide', '9', '--require-native-table-slide', '10',
      '--require-native-table-slide', '11', '--require-native-table-slide', '13', '--require-native-table-slide', '14'],
    explicitTotalSlideCount: 14,
    requiredNativeTableOwnerSlides: [2, 9, 10, 11, 13, 14],
    requiredNativeChartOwnerSlides: [],
    fontPolicy: { basis: 'design', families: [FONT, 'Arial'] },
    verifyArtifactToolImport: true,
    receiptPath: path.join(TMP_DIR, `final-${buildId}.validation.json`),
  });
  // The finalizer writes a fresh immutable revision, then copy the exact
  // validated bytes to the requested canonical deliverable destination.
  await fs.copyFile(result.finalPath, OUT);
  const outputHash = createHash('sha256').update(await fs.readFile(OUT)).digest('hex');
  if (outputHash !== result.finalSha256) throw new Error('Canonical copy hash mismatch');
  await fs.writeFile(path.join(TMP_DIR, 'latest.validation.json'), JSON.stringify({
    canonicalOutput: OUT, canonicalSha256: outputHash,
    finalizerReceipt: result.receiptPath, validatedRevision: result.finalPath,
    slideCount: 14, packageIntegrityPassed: true, layoutFindings: 0,
  }, null, 2));
  console.log(JSON.stringify({ finalPath: OUT, byteCount: result.byteCount, sha256: result.finalSha256, receiptPath: result.receiptPath }));
}
