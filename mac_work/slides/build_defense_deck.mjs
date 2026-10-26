/**
 * 题目4答辩：可编辑、16:9、北邮蓝白版式，黑白技术流程图。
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
const TMP_DIR = path.join(workspaceDir, 'tmp/rich_defense_2026-10-26');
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
const NAVY = '#073B79', PALE = '#F2F6FB', RULE = '#CED9E7';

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
  slide.hidden = n > 7;
  slide.shapes.add({geometry:'rect',name:'页眉底色',position:{left:0,top:0,width:W,height:6},fill:NAVY,line:{fill:'none',width:0}});
  text(slide, title, 64, 44, 1130, 67, 43, { bold: true, color:NAVY, name: 'slide-title' });
  text(slide, n <= 7 ? `${n}/7` : `备${n-7}`, 1145, 663, 72, 37, 18, { align: 'right', color: NAVY, font: 'Arial', bold:true, name: 'page-number' });
  slide.speakerNotes.text = notes;
  return slide;
}
function node(slide, label, x, y, w, h = 86, size = 25, geometry = 'rect', options = {}) {
  const s = slide.shapes.add({ geometry, name: label.replaceAll('\n', ' '),
    position: { left: x, top: y, width: w, height: h }, fill: options.fill || WHITE,
    line: { style: 'solid', fill: K, width: options.lineWidth || 1.8 } });
  s.text = label;
  s.text.style = { typeface: FONT, fontSize: size, color: options.ink || K, bold: options.bold || false,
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
  t.borders.assign({ fill: RULE, width: 0.65, style: 'solid' });
  const all = t.cells.block({ row: 0, column: 0, rowCount: values.length, columnCount: values[0].length });
  all.assign({ fill: WHITE, margins: { left: 14, right: 12, top: 8, bottom: 8 },
    textStyle: { typeface: FONT, fontSize: size, color: K, verticalAlignment: 'middle' } });
  for (let r = 0; r < values.length; r++) {
    t.rows[r].height = h / values.length;
    for (let c = 0; c < values[0].length; c++) {
      const cell = t.getCell(r, c);
      cell.text.style = { typeface: FONT, fontSize: size, color: r===0 ? WHITE : K,
        bold: r === 0, verticalAlignment: 'middle', alignment: c === 0 ? 'left' : 'center',
        autoFit: 'none', wrap: 'square' };
      cell.fill = r===0 ? NAVY : r%2===0 ? PALE : WHITE;
    }
  }
  return t;
}

function rule(slide,x1,y1,x2,y2,color=RULE,width=1) {
  slide.shapes.add({geometry:'line',position:{left:Math.min(x1,x2),top:Math.min(y1,y2),
    width:Math.abs(x2-x1),height:Math.abs(y2-y1)},line:{fill:color,width,style:'solid'}});
}
async function logo(slide,x,y,size) {
  const bytes=await fs.readFile(path.join(workspaceDir,'mac_work/figures/bupt-logo.jpg'));
  if(createHash('sha256').update(bytes).digest('hex').toUpperCase()!=='C9A04FC50D83B2E21C6F494A2DE29B7512E06FB64C4B3D2A78D79600B519DB34')throw new Error('Logo source changed');
  slide.images.add({blob:bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.byteLength),
    contentType:'image/jpeg',alt:'北京邮电大学原校徽',fit:'contain',position:{left:x,top:y,width:size,height:size}});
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


// Native data diagrams are derived from the final ROM and verified replay rows.
function dataCell(slide, x, y, size, fill, label = '', ink = K, edge = '#999999') {
  const shape = slide.shapes.add({geometry: 'rect', name: `数据格 ${label}`,
    position: {left: x, top: y, width: size, height: size}, fill,
    line: {fill: edge, width: 0.7, style: 'solid'}});
  if (label) {
    shape.text = label;
    shape.text.style = {typeface: FONT, fontSize: size * 0.5, bold: true,
      color: ink, alignment: 'center', verticalAlignment: 'middle', insets: 0};
  }
  return shape;
}
function board(slide, frame, x, y, cell = 25) {
  for (let row=0; row<8; row++) for (let col=0; col<8; col++) {
    const red = (frame.matrix.redRowsByY[row] >> col) & 1;
    const green = (frame.matrix.greenRowsByY[row] >> col) & 1;
    const color = red && green ? '#F2CC4D' : red ? '#D32F2F' : green ? '#21864B' : WHITE;
    dataCell(slide, x+col*cell, y+row*cell, cell, color);
  }
}
function partition(slide, rows, x, y, cell = 57) {
  const grid=rows.map(r=>r.split(''));
  for (let r=0;r<4;r++) for(let c=0;c<3;c++) {
    const v=grid[r][c];
    dataCell(slide,x+c*cell,y+r*cell,cell,v==='1'?K:WHITE,v,v==='1'?WHITE:K,K);
    const edges=[];
    if(r===0 || grid[r-1][c]!==v) edges.push([[c,r],[c+1,r]]);
    if(c===0 || grid[r][c-1]!==v) edges.push([[c,r],[c,r+1]]);
    if(r===3) edges.push([[c,r+1],[c+1,r+1]]);
    if(c===2) edges.push([[c+1,r],[c+1,r+1]]);
    for(const [a,b] of edges) slide.shapes.add({geometry:'line',position:{
      left:x+Math.min(a[0],b[0])*cell,top:y+Math.min(a[1],b[1])*cell,
      width:Math.abs(b[0]-a[0])*cell,height:Math.abs(b[1]-a[1])*cell},
      line:{fill:K,width:2.4,style:'solid'}});
  }
}
const replay=JSON.parse(await fs.readFile(path.join(workspaceDir,'mac_work/data/legal_replays/level1.json')));
const replayHash=createHash('sha256').update(await fs.readFile(path.join(workspaceDir,'mac_work/data/legal_replays/level1.json'))).digest('hex').toUpperCase();
if(replayHash!=='AF8600619BE26F550E14D31733819EB29172210513C3A277E957608A28423616') throw new Error('Replay source changed');
const goalModel=require(path.join(workspaceDir,'verify_goal_solutions.js'));
const spec=goalModel.cases[0], allSolutions=goalModel.solutions[0];
const rowsFor=solution=>{
  const rows=Array.from({length:4},()=>Array(3).fill('0'));
  solution.forEach((pose,i)=>goalModel.cellsForPose(spec.shapes[i],pose).forEach(([x,y])=>{
    if(x<2||x>4||y<2||y>5||rows[y-2][x-2]!=='0') throw new Error('Invalid goal partition');
    rows[y-2][x-2]=String(i+1);
  }));
  if(rows.flat().includes('0'))throw new Error('Incomplete goal partition');
  return rows.map(r=>r.join(''));
};
const partitions=[rowsFor(allSolutions[1]),rowsFor(allSolutions[2])];
if(JSON.stringify(partitions)!==JSON.stringify([['111','113','123','223'],['111','112','122','333']]))throw new Error('Goal example differs');
const poseKey=p=>`${p.x},${p.y},${p.orientation}`;
const firstPose=poseKey(allSolutions[1][0]);
const compatible=allSolutions.map((s,i)=>poseKey(s[0])===firstPose?i:-1).filter(i=>i>=0);
if(JSON.stringify(compatible)!=='[1,2]')throw new Error('Compatible solution set differs');

// 1. Split cover with the original emblem and actual target data.
{
  const s=deck.slides.add();s.background.fill=NAVY;
  s.shapes.add({geometry:'rect',name:'封面文字底色',position:{left:0,top:0,width:744,height:H},fill:WHITE,line:{fill:'none',width:0}});
  await logo(s,64,53,82);
  text(s,'北京邮电大学',169,61,525,38,27,{bold:true,color:NAVY});
  text(s,'数字电路与逻辑设计实验（下）',169,105,525,33,21,{color:G});
  text(s,'简易拼图\n游戏',64,220,650,187,78,{bold:true,color:NAVY,name:'cover-title'});
  text(s,'题目 4   课程实验答辩',68,440,635,52,34);
  text(s,'刘稣安   2024210879',68,555,635,42,28);
  text(s,'专业班级   2024211204',68,607,635,34,23,{color:G});
  text(s,'8×8 双色点阵',805,131,428,43,32,{bold:true,color:WHITE,align:'center'});
  board(s,replay.previewFrame,851,217,40);
  text(s,'第一关目标预览',806,568,426,39,24,{color:WHITE,align:'center'});
  s.speakerNotes.text='平台：MAX II EPM1270T144C5，50 MHz。硬件基线：2026-10-12 14:25:18。封面点阵依据第一关真实目标数据绘制，为目标示意。原校徽来源及MIT许可：mac_work/template_reference/BUPT-Report-Typst/。'+facts;
}
// 2. One visual overview, not a complete rules lecture.
{
  const s=base('游戏功能与操作过程',2,'三关限时30、40、50秒，每关先预览5秒。第三关含矩形与紧凑十字两类目标。图示来自第一关ROM条目0的合法按键回放，依次选用previewFrame、frames[0]、frames[1]、frames[63]。最后一帧是全锁完成提交边沿，随后进入下一关预览。所有颜色取已校验数据，不是新增RTL仿真或实物照片。来源：mac_work/data/legal_replays/level1.json、puzzle_game_pkg.vhd、piece_core.vhd。');
  text(s,'8×8 双色点阵，三关限时 30／40／50 秒',66,127,1148,46,33,{bold:true});
  const frames=[replay.previewFrame,replay.frames[0],replay.frames[1],replay.frames[63]];
  const labels=['预览目标','全红入场','绿色选中','黄色锁定'];
  for(let i=0;i<4;i++){
    board(s,frames[i],66+i*300,211);
    text(s,String(i+1).padStart(2,'0'),66+i*300,429,215,31,20,{color:NAVY,align:'center',font:'Arial',bold:true});
    text(s,labels[i],66+i*300,469,215,44,28,{bold:true,align:'center'});
    if(i<3)polyArrow(s,[[282+i*300,310],[347+i*300,310]]);
  }
  text(s,'预览后选择拼片，移动或旋转，再确认锁定',66,550,1148,53,33,{color:NAVY});
  text(s,'按最终 ROM 与合法按键离线回放，图示为第一关关键帧',66,627,1100,32,22,{color:G});
}
// 3. Native editable system diagram.
{
  const s = base('核心控制与数据通路', 3, '本页是核心通路，外围驱动、音效和公共使能扇出省略。完整总体框图见 figures/system_architecture_current.svg。顶层使用一个 50 MHz 主时钟，SW7 为复位与输出门控。tick_gen 产生扫描和自检使能，game_ctrl 独立维护重装游戏秒相位。game_ctrl 的 ce_game_1s 同时送倒计时和 score_ctrl。布局在进入预览时锁存，拼片在进入 PLAY 时加载。piece_core 的 level_complete 和 wrong_confirm 反馈给 game_ctrl。' + facts + ' 代码：puzzle_game_top.vhd、tick_gen.vhd、game_ctrl.vhd、layout_loader.vhd、piece_core.vhd、goal_solutions_pkg.vhd、score_ctrl.vhd、buzzer_ctrl.vhd。');
  const keys = node(s, '按键\nkeypad_ctrl', 64, 210, 300, 86);
  const game = node(s, '状态与计时\ngame_ctrl', 485, 210, 310, 86,25,'rect',{fill:K,ink:WHITE,bold:true});
  const layout = node(s, '可解初态\nlayout_loader', 905, 210, 310, 86);
  const rom = node(s, '目标解常量包\ngoal_solutions_pkg', 64, 445, 300, 100, 23);
  const piece = node(s, '拼片／多解确认\npiece_core', 485, 445, 310, 100,26,'rect',{bold:true,lineWidth:3});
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

  text(s, '同一游戏秒驱动倒计时与评分，合法事件驱动后续响应', 66, 621, 1135, 39, 27, { color: NAVY });
}

// 4. Candidate state and checked commit, native black-and-white diagram.
{
  const s=base('动作检查与提交',4,'piece_core对移动和旋转先形成候选坐标/方向，边界检查后串行比较局部像素与其余片。全部通过才提交并输出单周期move_accepted。越界或碰撞保持原状态，不计移动步数、不扣动作分，但游戏秒扣分仍可能发生。忙态忽略额外拼片键；复位、退出PLAY、重装关卡取消未提交检查。来源：piece_core.vhd、score_ctrl.vhd。');
  text(s,'候选位置通过检查后，才写回拼片状态',66,130,1148,50,34,{bold:true});
  const a=node(s,'形成候选\n坐标与方向',66,245,260,90,28);
  const b=node(s,'边界合法\n且无碰撞？',467,220,330,140,27,'diamond');
  const c=node(s,'提交更新\n产生接受事件',950,245,265,90,28,'rect',{fill:K,ink:WHITE,bold:true});
  const d=node(s,'保持原状态',467,450,330,85,28);
  connect(s,a,b);connect(s,b,c);connect(s,b,d,'bottom','top');
  text(s,'通过',831,248,95,34,25);
  text(s,'不通过',650,392,140,36,25);
  text(s,'分周期执行\n复用比较逻辑',885,398,330,90,29,{color:NAVY});
  text(s,'非法动作保持原状，不计步、不扣动作分',66,588,1148,48,32,{bold:true,color:NAVY});
}
// 5. Two real ROM partitions share the first locked piece.
{
  const s=base('多解确认',5,'第一关目标是x=2..4、y=2..5，12种几何铺法。展示最终ROM索引1与2，二者阶梯片均为(2,2,1)，固定该片后兼容集合恰为{1,2}。A中L片(2,4,1)、直条(4,3,1)；B中L片(3,3,1)、直条(2,5,0)。进一步确认L片只保留对应一个完整解。示意为目标局部网格，数字是拼片号，黑色突出共同片1，非真实点阵颜色或新仿真波形。加入本次候选后筛选完整解，非空才锁定，为空则错误确认。保证几何可补全，不保证在线移动路线。来源：goal_solutions_pkg.vhd:46–80、piece_core.vhd:381–443、verify_goal_solutions.js。');
  text(s,'同一目标允许多种完整铺法',66,128,1148,48,34,{bold:true});
  text(s,'铺法 A',104,204,215,41,29,{bold:true,align:'center',color:NAVY});
  text(s,'铺法 B',399,204,215,41,29,{bold:true,align:'center',color:NAVY});
  partition(s,partitions[0],110,258,67);
  partition(s,partitions[1],405,258,67);
  text(s,'锁定相同的片 1，仍保留 A、B 两种答案',66,551,610,49,27,{bold:true});
  rule(s,700,201,700,576);
  text(s,'初始候选',756,205,430,36,24,{color:G});
  text(s,'12',755,250,205,91,76,{bold:true,font:'Arial'});
  text(s,'种完整铺法',917,286,282,43,29);
  polyArrow(s,[[799,352],[799,405]]);
  text(s,'加入片 1 的锁定条件',838,359,362,40,25);
  text(s,'2',755,423,205,91,76,{bold:true,font:'Arial'});
  text(s,'种仍兼容：A、B',858,461,344,43,29);
  text(s,'每次确认：筛选后非空才锁定，为空则判错',66,611,1140,47,31,{bold:true,color:NAVY});
  text(s,'目标局部示意，数字为拼片编号',66,666,1000,28,19,{color:G});
}
// 6. Genuine cropped waveform, exact preview timer.
{
  const s = base('完整预览与共享游戏秒', 6, 'A：1990 ns START 后进入预览，B：11990 ns 进入 PLAY 并装载 30。两点相隔 500 个 50 MHz 输入时钟。DUT G_CLK_HZ=100，因此是 5 个缩参数逻辑秒，不是实物秒长的测量。硬件参数仍为 50000000。START 和关卡切换重装 second_phase。来源：game_ctrl.vhd、puzzle_game_top.vhd、figures/quartus_2026-10-18/preview.png、waveform_sources.json、deliverables/latex/quartus_wave_figures_final.tex。');
  text(s, '重启和换关都从完整秒开始', 66, 122, 1136, 44, 31, { bold: true });
  const p = await wavePanel(s, 'preview', [1085, 1726],
    ['state_o', 'time_tens_o', 'time_ones_o', 'ce_game_1s_o', 'score_ones_o'], 66, 200, 1146);
  eventBox(s, p, 1138.25, 'state_o'); eventBox(s, p, 1642.25, 'time_tens_o');
  text(s,'A',p.x(1138.25)-12,171,32,29,24,{bold:true,color:NAVY});
  text(s,'B',p.x(1642.25)-12,171,32,29,24,{bold:true,color:NAVY});
  const spanY=p.bottom+13;
  rule(s,p.x(1138.25),spanY,p.x(1642.25),spanY,K,1.5);
  rule(s,p.x(1138.25),spanY-9,p.x(1138.25),spanY+4,K,1.5);
  rule(s,p.x(1642.25),spanY-9,p.x(1642.25),spanY+4,K,1.5);
  text(s,'500 时钟，完整 5 个逻辑秒',340,spanY+12,860,44,31,{bold:true,color:NAVY,align:'center'});
  text(s,'A  1990 ns，进入预览',66,568,570,43,26,{bold:true});
  text(s,'B  11990 ns，进入 PLAY',658,568,555,43,26,{bold:true});
  text(s,'原截图选行裁取，BCD 读数。缩参数验证，硬件每秒为 50000000 时钟',66,633,1136,33,21,{color:G});
  s.speakerNotes.text += '\n图中只选取状态、BCD倒计时、游戏秒与评分个位，并保持各原信号像素和时间轴的统一横向缩放。去掉Value-at游标快照列，避免将16.48 ns处的快照误当事件值。黑框分别定位预览入口与装载30的十位变化。来源：mac_work/data/wave_panel_layout.json、wave_annotation_evidence.json。';
}

// 7. Finish here during the timed talk. Backup slides are hidden.
{
  const s=base('实现结果与验证',7,'最终Full Compilation：2026-10-12 14:25:18，0 errors、2 warnings。Fitter占用1252/1270 LE，综合估算1276 LE。Fmax 51.95 MHz、period19.248ns、setup+0.752ns、hold+1.382ns，受约束内部路径失败0。外部I/O延迟未约束。共享时基模块由152 LE/73寄存器降为54 LE/29寄存器，节约98 LE/44寄存器。PV与独立V均成功，三关手工检查正常，已线下向老师演示。来源：evidence/final_build_2026-10-12/、evidence/preview_display_fix_build_2026-10-12.json、最终PV/V日志。');
  text(s,'1252 / 1270 LE',66,153,620,75,51,{bold:true,color:NAVY});
  text(s,'51.95 MHz',737,153,470,75,51,{bold:true,color:NAVY});
  rule(s,687,152,687,277);
  text(s,'最终适配，剩余 18 LE',68,232,590,38,26,{color:G});
  text(s,'内部 50 MHz 约束通过',739,232,470,38,26,{color:G});
  table(s,[['检查','结果'],['模块及专项回归','均通过'],['镜像写入与独立校验','均成功'],['三关实物检查','正常，已线下演示']],66,305,1146,250,[470,676],27);
  text(s,'检查后提交，多解兼容，完整计时',66,596,1130,48,33,{bold:true,color:NAVY});
  text(s,'外部 I/O 延迟未约束',66,651,850,28,20,{color:G});
}
// 4. Native state diagram. Diagram is intentionally concise.
{
  const s = base('备份：六状态控制', 8, '上电复位进入 SELF_TEST，自检两个 1 秒使能后进入 STANDBY。START 除自检外均可回到第 1 关 PREVIEW。PREVIEW 满 5 秒进入 PLAY。第 1、2 关成功直接进入下一关 PREVIEW，第 3 关成功进入 WIN。失败或超时进入 LOSE。PLAY 中完成信号优先于失败和秒到时。来源：game_ctrl.vhd。');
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
// 13. Backup, editable key mapping and score.
{
  const s = base('备份：按键、评分与显示', 9, 'START 可在 PREVIEW、PLAY、WIN、LOSE 和 STANDBY 重新开始，自检期间不响应。实际板面 KEY2 上移、KEY4 下移，以 keypad_ctrl 译码后的功能码为准。评分初值 99、步数初值 00。PLAY 合法移动或旋转增加一步、扣 1 分；ce_game_1s 有效且 level_complete 为 0 时再扣 1 分。两项条件同拍成立累计扣 2 分；本关完成事件同拍时免除该次秒扣分。步数饱和 99，分数下限 00，START 重置。来源：puzzle_game_pkg.vhd、keypad_ctrl.vhd、score_ctrl.vhd、puzzle_game_top.vhd。');
  table(s, [['译码键', '功能', '译码键', '功能'], ['7', '开始／重启', '5', '选择'],
    ['2／8', '上／下', '4／6', '左／右'], ['0', '顺时针旋转', '9', '确认']],
    66, 148, 1146, 245, [225, 348, 225, 348], 28);
  text(s, '初始 99 分，合法动作扣 1 分，未完成时每秒再扣 1 分', 66, 423, 1140, 49, 28, { bold: true });
  text(s, '动作与计时扣分叠加，最低 0 分，START 重置', 66, 483, 1140, 48, 28);
  text(s, '预览看秒数和关卡，游戏看剩余时间，结局看步数和得分', 66, 542, 1140, 40, 25);
  text(s, '板面 KEY2 上移、KEY4 下移，以功能译码为准', 66, 598, 1120, 37, 24, { color: G });
}

// 10. Counts and one genuine raw waveform, reserved for questions.
{
  const s=base('备份：回归覆盖与锁定波形',10,'2026-10-18 23:45:49–23:52:33同源重新仿真。多解449用例=432正例+17异常/控制；216带编号/朝向答案各按正序、倒序。离线另核验4752顺序组合与18864前缀，不能混称全部经网表仿真。波形3490ns第三次锁定与完成同时有效，3510ns锁定脉冲归零，完成保持。该波形展示一个典型用例，并非主讲第5页A/B例子的并排测试。来源：simulation/results/2026-10-18/、figures/quartus_2026-10-18/multisolution.png、wave_annotation_evidence.json。');
  table(s,[['测试范围','规模','结果'],['模块回归','6 组','PASS'],['多解确认','449 用例','PASS'],['共享时基','400016 断言','PASS'],['UI／预览显示','9／136 用例','PASS']],66,132,1146,270,[430,480,236],25);
  text(s,'3490 ns：第三次锁定，完成标志同时有效',66,408,1146,36,26,{bold:true});
  const wave=await wavePanel(s,'multisolution',[1678,2040],['lock_accepted_o','level_complete_o'],66,451,1146,375);
  eventBox(s,wave,1856,'lock_accepted_o');eventBox(s,wave,1856,'level_complete_o');
  text(s,'原始 Quartus 波形局部：锁定脉冲持续一拍，完成标志保持',66,657,1055,30,21,{color:G});
}
// 14. Backup: likely oral questions and validation boundaries.
{
  const s = base('备份：设计取舍与适用范围', 11, '供随机模块追问时使用。随机性来自 8 位固定种子 LFSR 和可解 ROM，布局与方向绑定，不是独立均匀随机旋转。确认判断维护几何可完成的前缀，不保证任意剩余拼片的无障碍移动路线。多解硬件验证涵盖全部编号解的正序和倒序两种锁定顺序，不是全部锁定顺序穷举。外部 I/O 延迟未约束，内部时序结果不能替代板端完整电气时序验证。来源：evidence/final_version_facts_2026-10-18.md、verify_goal_solutions.js、layout_loader.vhd、piece_core.vhd。');
  table(s, [['问题', '本实验口径'],
    ['随机初态', '固定种子 LFSR，选择可解 ROM 布局'],
    ['多解确认', '几何前缀仍可完成，允许不同完整答案'],
    ['仿真时间', '缩参数逻辑秒，硬件保持 50 MHz'],
    ['覆盖范围', '模块及专项回归，配合三关上板手测']],
    66, 150, 1146, 380, [295, 851], 27);
  text(s, '内部时序满足 50 MHz 约束，外部 I/O 延迟未约束', 66, 583, 1140, 46, 29, { color: G });
}


const talk=[
 {title:'题目',seconds:10,shortSeconds:10,
  script:'老师好，我介绍的是基于 MAX II 的简易拼图游戏，重点说明动作判定、多解确认和完整预览计时。',
  short:'老师好，我介绍简易拼图游戏，重点是动作判定、多解确认和预览计时。',
  point:'介绍题目后翻页，不逐项读学号和班级。'},
 {title:'游戏功能与操作过程',seconds:30,shortSeconds:20,
  script:'游戏在八乘八双色点阵上运行，共三关，限时三十、四十和五十秒。每关先预览目标五秒，再选择、移动、旋转和确认拼片。看这组第一关回放：入场时全红，选中变绿，确认后变黄并锁定。前两关完成后自动换关。',
  short:'游戏共三关，每关先预览五秒。玩家选择、移动、旋转并确认拼片，点阵以红、绿、黄表示未选中、选中和锁定。',
  point:'从左到右指四帧，只解释颜色和操作顺序。图是规则回放，不称为实物录像。'},
 {title:'核心控制与数据通路',seconds:35,shortSeconds:25,
  script:'所有模块共用五十兆赫主时钟，低速扫描信号只作使能。框图中，控制器管理状态与游戏时间，拼片核心处理动作和确认，再把合法事件送给评分和音效。游戏秒也送到评分模块，保证倒计时与按秒扣分在同一时钟沿更新。这样可以分别检查一次操作的判断过程和后续响应。',
  short:'全部模块共用五十兆赫时钟，扫描只作使能。控制器管理流程和时间，拼片核心处理操作，合法事件再驱动评分与音效。倒计时和按秒扣分共用游戏秒。',
  point:'只指 game_ctrl、piece_core、score_ctrl 三处，不逐个念模块名。'},
 {title:'动作检查与提交',seconds:45,shortSeconds:35,
  script:'一次移动或旋转先形成候选坐标和方向，不立即改写当前状态。接着检查边界，并逐片比较像素是否碰撞。只有全部通过，才一次性提交更新，同时产生接受事件用于计步和扣动作分。否则局面保持不变。这些检查分周期执行，可以复用比较逻辑，适合当前逻辑单元紧张的器件。',
  short:'移动和旋转先形成候选，边界和碰撞检查全部通过后才提交，并产生一次接受事件。失败则保持原状，不计步、不扣动作分。分周期检查能够复用比较逻辑。',
  point:'先沿上方通过分支，再指下方保持分支。不要把非法动作说成游戏失败。'},
 {title:'多解确认',seconds:55,shortSeconds:40,
  script:'这是判定部分的重点。第一关共有十二种合法几何铺法，如果只比较固定答案，就会误拒绝其他正确结果。左边两种铺法中，黑色阶梯片位置相同，剩余两片的放法不同，所以锁定阶梯片后，两个答案都应保留。硬件每次确认都加入本次拼片条件，继续筛选兼容的完整解。筛选后集合非空才锁定，随后确认其他片时再缩小集合。它检查几何上能否补全，不执行在线移动路径规划。',
  short:'第一关有十二种合法几何铺法。图中相同阶梯片锁定后，两种剩余铺法都应保留。每次确认都加入当前候选，筛选完整解集合，非空才锁定，为空则判错。这里检查几何补全，不计算移动路径。',
  point:'先指两图共同的片1，再指出片3横放与竖放的区别，最后指右侧筛选流程。'},
 {title:'完整预览与共享游戏秒',seconds:35,shortSeconds:25,
  script:'计时的关键是起点。直接数自由运行秒脉冲，第一次间隔可能不足一秒。因此开始和自动换关时，都重装游戏秒相位。图中从 A 进入预览到 B 进入游戏，相隔五百个时钟，对应缩参数下的五个完整逻辑秒。硬件仍按五十兆赫计时，倒计时与按秒扣分共用这个使能。',
  short:'自由运行秒脉冲可能使首次间隔不足一秒，因此开始和换关时重装秒相位。图中 A 到 B 是五个完整逻辑秒，采用缩参数验证；实际硬件仍按五十兆赫计时。',
  point:'只指A、B与中间五段，不逐行解码总线，不把逻辑秒说成实物实测秒长。'},
 {title:'实现结果与验证',seconds:30,shortSeconds:25,
  script:'最终适配使用一千二百五十二个逻辑单元，还剩十八个，已约束内部路径满足五十兆赫要求。模块与专项回归通过，最终镜像完成写入及独立校验，三关实物检查正常，也已完成线下演示。设计重点就是检查后提交、多解兼容确认和秒相位重装。我的介绍结束，谢谢老师。',
  short:'最终占用一千二百五十二个逻辑单元，剩余十八个，内部五十兆赫约束通过。仿真、镜像写入和独立校验通过，三关实物检查正常。以上是本设计的三个重点，谢谢老师。',
  point:'先报占用，再概括验证，停在本页。备份页默认隐藏，追问再跳转。'}
];
if(talk.reduce((s,p)=>s+p.seconds,0)!==240 || talk.reduce((s,p)=>s+p.shortSeconds,0)!==180)throw new Error('Talk duration differs');
for(let i=0;i<talk.length;i++){
  const slide=deck.slides.items[i],p=talk[i];
  slide.speakerNotes.text=`建议用时：${p.seconds} 秒。\n讲法：${p.script}\n\n指图与停顿：${p.point}\n\n3分钟压缩讲法：${p.short}\n\n技术说明与来源：\n${slide.speakerNotes.text}`;
}
for(const slide of deck.slides.items.slice(7))slide.speakerNotes.text='本页为隐藏备份，主讲在第7页结束。老师追问相关问题时再展示。\n\n'+slide.speakerNotes.text;
let guide='题目4答辩讲解提纲（3–5分钟）\n\n建议按4分钟练习：前7页主讲，后4页为隐藏备份。正常放映跳过备份页。\n每页备注均包含完整讲法、指图位置和3分钟压缩讲法。\n\n';
guide+='只抓三个重点：检查后提交、多解兼容确认、秒相位重装。\n用鼠标指图解释因果，不逐字读模块名、按键表或测试清单。\n\n';
for(const [i,p] of talk.entries())guide+=`第${i+1}页 ${p.title}（${p.seconds}秒）\n${p.script}\n指图：${p.point}\n\n`;
guide+='如果只给3分钟\n使用下面压缩讲法，仍讲前7页。时间为10、20、25、35、40、25、25秒，合计180秒。\n\n';
for(const [i,p] of talk.entries())guide+=`第${i+1}页（${p.shortSeconds}秒）：${p.short}\n\n`;
guide+='追问导航\n第8页：六状态及START优先级。\n第9页：按键、评分、分阶段显示。\n第10页：回归覆盖和原始锁定波形。\n第11页：随机性、几何补全、内部时序等适用范围。\n\n';
guide+='操作建议\n在PowerPoint中使用演讲者视图查看备注。主讲在第7页收束；老师追问时右键选择“查看所有幻灯片”并选相应备份页，或直接输入页码后回车。换机后先试播，确认中文字体和隐藏页行为。\n\n';
guide+='讲解时注意\n1. 非法移动不扣动作分，游戏按秒扣分仍可能发生。\n2. 集合必须加入本次候选后重新筛选，非空才允许锁定。\n3. 第一关12是几何铺法数，216是全部关卡带编号/朝向的验证答案数，68是ROM查询条目数。\n4. 波形是缩参数功能仿真，过程图是模型回放，都不称为新增实物测量。\n5. 内部50 MHz时序通过，外部I/O延迟未约束。\n6. 共享时基模块从152 LE降至54 LE，节约98 LE，不把它说成整机对照结果。\n';
await fs.writeFile(path.join(workspaceDir,'mac_work/output/题目4答辩讲解提纲_3至5分钟.txt'),guide,'utf8');
await fs.writeFile(path.join(TMP_DIR,'talk-plan.json'),JSON.stringify({mainSlides:7,backupSlides:4,seconds:240,shortSeconds:180,talk,partitions,compatible},null,2));

for(const [index,slide] of deck.slides.items.entries()){
  const stem=`slide-${String(index+1).padStart(2,'0')}`;
  const preview=await deck.export({slide,format:'png',scale:1.25});
  await fs.writeFile(path.join(RENDERS,`${stem}.png`),new Uint8Array(await preview.arrayBuffer()));
  const layout=await slide.export({format:'layout'});
  await fs.writeFile(path.join(TMP_DIR,`${stem}.layout.json`),await layout.text());
  console.log(`Rendered ${stem}`);
}
await fs.writeFile(path.join(TMP_DIR,'presentation.proto.json'),JSON.stringify(deck.toProto()));
const candidatePath=path.join(TMP_DIR,'candidate.pptx');
await(await PresentationFile.exportPptx(deck)).save(candidatePath);
if(!process.argv.includes('--render-only')){
  const tableOwners=[7,9,10,11];
  const result=await finalizePresentation({
    workspaceDir,candidatePath,finalPath:VALIDATED,pythonExecutable:RUNTIME_PYTHON,
    integrityValidatorPath:path.join(SKILL_DIR,'container_tools/inspect_presentation_package_integrity.py'),
    layoutValidatorPath:path.join(SKILL_DIR,'container_tools/inspect_presentation_layout_geometry.py'),
    layoutArgs:['--expected-slide-size-emu','12192000,6858000','--validate-bullet-geometry','--validate-heading-fit',...tableOwners.flatMap(n=>['--require-native-table-slide',String(n)])],
    explicitTotalSlideCount:11,requiredNativeTableOwnerSlides:tableOwners,requiredNativeChartOwnerSlides:[],
    fontPolicy:{basis:'design',families:[FONT,'Arial']},verifyArtifactToolImport:true,
    receiptPath:path.join(TMP_DIR,`final-${buildId}.validation.json`),
  });
  await fs.copyFile(result.finalPath,OUT);
  const outputHash=createHash('sha256').update(await fs.readFile(OUT)).digest('hex');
  if(outputHash!==result.finalSha256)throw new Error('Canonical copy hash mismatch');
  await fs.writeFile(path.join(TMP_DIR,'latest.validation.json'),JSON.stringify({canonicalOutput:OUT,canonicalSha256:outputHash,
    finalizerReceipt:result.receiptPath,validatedRevision:result.finalPath,slideCount:11,mainSlides:7,backupSlides:4,
    packageIntegrityPassed:true,layoutFindings:0},null,2));
  console.log(JSON.stringify({finalPath:OUT,byteCount:result.byteCount,sha256:result.finalSha256,receiptPath:result.receiptPath}));
}
