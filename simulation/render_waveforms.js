const fs = require('fs');
const path = require('path');

function parseVcd(file) {
  const lines = fs.readFileSync(file, 'utf8').split(/\r?\n/);
  const names = new Map();
  const changes = new Map();
  let time = 0;
  let inDefinitions = true;
  for (const line0 of lines) {
    const line = line0.trim();
    if (inDefinitions && line.startsWith('$var ')) {
      const m = line.match(/^\$var\s+\w+\s+(\d+)\s+(\S+)\s+(.+?)\s+\$end$/);
      if (m) {
        const [, width, id, rawName] = m;
        names.set(id, { width: Number(width), name: rawName.replace(/^\\\|[^|]+\|/, '') });
        changes.set(id, []);
      }
    } else if (line === '$enddefinitions $end') {
      inDefinitions = false;
    } else if (line.startsWith('#')) {
      time = Number(line.slice(1)) / 1000; // Quartus output is in ps; figures use ns.
    } else if (!inDefinitions && line.startsWith('b')) {
      const m = line.match(/^b([01xXzZ]+)\s+(\S+)$/);
      if (m && changes.has(m[2])) changes.get(m[2]).push([time, m[1].toLowerCase()]);
    } else if (!inDefinitions) {
      const m = line.match(/^([01xXzZ])(\S+)$/);
      if (m && changes.has(m[2])) changes.get(m[2]).push([time, m[1].toLowerCase()]);
    }
  }

  function entry(name) {
    const found = [...names.entries()].find(([, info]) => info.name === name);
    if (!found) throw new Error(`Signal not found: ${name}`);
    return found;
  }
  function valueAtId(id, t, fallback = 'x') {
    let value = fallback;
    for (const [ct, cv] of changes.get(id)) {
      if (ct > t) break;
      value = cv;
    }
    return value;
  }
  function scalarTimeline(name, start, end) {
    const [id] = entry(name);
    const source = changes.get(id);
    const out = [[start, valueAtId(id, start, '0')]];
    for (const [t, v] of source) if (t > start && t <= end) out.push([t, v]);
    return out;
  }
  function busValue(base, width, t) {
    const direct = [...names.entries()].find(([, info]) => info.width === width &&
      (info.name === base || info.name === `${base} [${width - 1}:0]`));
    if (direct) return valueAtId(direct[0], t).padStart(width, '0');
    let result = '';
    for (let bit = width - 1; bit >= 0; bit--) result += valueAtId(entry(`${base}[${bit}]`)[0], t, 'x');
    return result;
  }
  function busTimeline(base, width, start, end) {
    const relevant = [...names.entries()].filter(([, info]) =>
      info.name === base || info.name === `${base} [${width - 1}:0]` || info.name.startsWith(`${base}[`));
    const times = new Set([start]);
    for (const [id] of relevant) for (const [t] of changes.get(id)) if (t > start && t <= end) times.add(t);
    return [...times].sort((a, b) => a - b).map(t => [t, busValue(base, width, t)]);
  }
  return { scalarTimeline, busTimeline, busValue };
}

function esc(text) {
  return String(text).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&apos;' }[c]));
}

function makeWaveSvg({ title, subtitle, start, end, lanes, markers = [], notes = [], width = 1700 }) {
  const left = 225, right = 55, top = 145, rowH = 72, axisH = 70;
  const height = top + lanes.length * rowH + axisH + 55;
  const plotW = width - left - right;
  const x = t => left + (t - start) / (end - start) * plotW;
  const parts = [];
  parts.push(`<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}">`);
  parts.push(`<rect width="100%" height="100%" fill="#f8fafc"/>`);
  parts.push(`<text x="${left}" y="48" font-family="Microsoft YaHei,Segoe UI,sans-serif" font-size="30" font-weight="700" fill="#0f172a">${esc(title)}</text>`);
  parts.push(`<text x="${left}" y="82" font-family="Microsoft YaHei,Segoe UI,sans-serif" font-size="17" fill="#475569">${esc(subtitle)}</text>`);
  parts.push(`<rect x="${left}" y="${top - 28}" width="${plotW}" height="${lanes.length * rowH + 18}" rx="10" fill="#ffffff" stroke="#cbd5e1"/>`);

  const tickCount = 10;
  for (let i = 0; i <= tickCount; i++) {
    const t = start + (end - start) * i / tickCount;
    const xx = x(t);
    parts.push(`<line x1="${xx}" y1="${top - 18}" x2="${xx}" y2="${top + lanes.length * rowH - 10}" stroke="#e2e8f0" stroke-width="1"/>`);
    parts.push(`<text x="${xx}" y="${top + lanes.length * rowH + 24}" text-anchor="middle" font-family="Consolas,monospace" font-size="14" fill="#64748b">${Math.round(t)}</text>`);
  }
  parts.push(`<text x="${left + plotW / 2}" y="${top + lanes.length * rowH + 52}" text-anchor="middle" font-family="Microsoft YaHei,Segoe UI,sans-serif" font-size="15" fill="#64748b">仿真时间 / ns</text>`);

  lanes.forEach((lane, idx) => {
    const y = top + idx * rowH;
    parts.push(`<text x="${left - 18}" y="${y + 24}" text-anchor="end" font-family="Consolas,Microsoft YaHei,monospace" font-size="17" fill="#1e293b">${esc(lane.label)}</text>`);
    parts.push(`<line x1="${left}" y1="${y + 42}" x2="${left + plotW}" y2="${y + 42}" stroke="#f1f5f9"/>`);
    if (lane.type === 'digital') {
      const hi = y + 7, lo = y + 35;
      let d = '';
      for (let i = 0; i < lane.data.length; i++) {
        const [t, value] = lane.data[i];
        const xx = x(t);
        const yy = value === '1' ? hi : lo;
        if (i === 0) d += `M ${xx} ${yy}`;
        else d += ` V ${yy} H ${xx}`;
        const nextT = i + 1 < lane.data.length ? lane.data[i + 1][0] : end;
        d += ` H ${x(nextT)}`;
      }
      parts.push(`<path d="${d}" fill="none" stroke="${lane.color || '#2563eb'}" stroke-width="3" stroke-linejoin="round"/>`);
    } else {
      for (let i = 0; i < lane.data.length; i++) {
        const [t, raw] = lane.data[i];
        const nextT = i + 1 < lane.data.length ? lane.data[i + 1][0] : end;
        if (nextT <= start || t >= end) continue;
        const x1 = x(Math.max(t, start)), x2 = x(Math.min(nextT, end));
        const val = lane.format ? lane.format(raw) : raw;
        parts.push(`<path d="M ${x1} ${y + 10} L ${x1 + 7} ${y + 21} L ${x1} ${y + 32} H ${x2} L ${x2 - 7} ${y + 21} L ${x2} ${y + 10} Z" fill="${lane.fill || '#eff6ff'}" stroke="${lane.color || '#2563eb'}" stroke-width="2"/>`);
        if (x2 - x1 > 32) parts.push(`<text x="${(x1 + x2) / 2}" y="${y + 26}" text-anchor="middle" font-family="Consolas,Microsoft YaHei,monospace" font-size="14" font-weight="600" fill="#0f172a">${esc(val)}</text>`);
      }
    }
  });

  for (const marker of markers) {
    const xx = x(marker.time);
    parts.push(`<line x1="${xx}" y1="${top - 18}" x2="${xx}" y2="${top + lanes.length * rowH - 10}" stroke="${marker.color || '#f97316'}" stroke-width="2" stroke-dasharray="7 6"/>`);
    parts.push(`<text x="${xx + 5}" y="${top - 36 + (marker.offset || 0)}" font-family="Microsoft YaHei,Segoe UI,sans-serif" font-size="15" font-weight="600" fill="${marker.color || '#c2410c'}">${esc(marker.label)}</text>`);
  }
  notes.forEach((note, i) => parts.push(`<text x="${left}" y="${height - 24 - (notes.length - 1 - i) * 23}" font-family="Microsoft YaHei,Segoe UI,sans-serif" font-size="15" fill="#334155">${esc(note)}</text>`));
  parts.push('</svg>');
  return parts.join('\n');
}

function combineBcd(vcd, start, end) {
  const times = new Set([start]);
  for (const [t] of vcd.busTimeline('time_tens_o', 4, start, end)) times.add(t);
  for (const [t] of vcd.busTimeline('time_ones_o', 4, start, end)) times.add(t);
  return [...times].sort((a, b) => a - b).map(t => {
    const tens = Number.parseInt(vcd.busValue('time_tens_o', 4, t), 2);
    const ones = Number.parseInt(vcd.busValue('time_ones_o', 4, t), 2);
    return [t, String(tens * 10 + ones).padStart(2, '0')];
  });
}

function combineScore(vcd, prefix, start, end) {
  const times = new Set([start]);
  for (const [t] of vcd.busTimeline(`${prefix}_tens_o`, 4, start, end)) times.add(t);
  for (const [t] of vcd.busTimeline(`${prefix}_ones_o`, 4, start, end)) times.add(t);
  return [...times].sort((a, b) => a - b).map(t => {
    const tens = Number.parseInt(vcd.busValue(`${prefix}_tens_o`, 4, t), 2);
    const ones = Number.parseInt(vcd.busValue(`${prefix}_ones_o`, 4, t), 2);
    return [t, String(tens * 10 + ones).padStart(2, '0')];
  });
}

const results = path.join(__dirname, 'results');
const figures = path.join(__dirname, '..', 'figures');
fs.mkdirSync(figures, { recursive: true });

const game = parseVcd(path.join(results, 'game_ctrl.vcd'));
const stateNames = { '000': 'SELF_TEST', '001': 'STANDBY', '010': 'PREVIEW', '011': 'PLAY', '100': 'WIN', '101': 'LOSE' };
fs.writeFileSync(path.join(figures, 'sim_game_state_waveform.svg'), makeWaveSvg({
  title: '状态机、三级关卡与倒计时功能仿真',
  subtitle: 'Quartus II 9.1 Functional Simulation；ce_1s 采用加速脉冲，状态转移条件与硬件运行一致',
  start: 0, end: 460,
  lanes: [
    { label: 'reset_n', type: 'digital', data: game.scalarTimeline('reset_n_i', 0, 460) },
    { label: 'key_valid', type: 'digital', data: game.scalarTimeline('key_valid_i', 0, 460), color: '#7c3aed' },
    { label: 'ce_1s', type: 'digital', data: game.scalarTimeline('ce_1s_i', 0, 460), color: '#0891b2' },
    { label: 'level_complete', type: 'digital', data: game.scalarTimeline('level_complete_i', 0, 460), color: '#ea580c' },
    { label: 'state', type: 'bus', data: game.busTimeline('state_o', 3, 0, 460), format: v => stateNames[v] || v, fill: '#f0fdf4', color: '#16a34a' },
    { label: 'level', type: 'bus', data: game.busTimeline('level_o', 2, 0, 460), format: v => `L${Number.parseInt(v, 2)}`, fill: '#fff7ed', color: '#f97316' },
    { label: 'time_s', type: 'bus', data: combineBcd(game, 0, 460), fill: '#fefce8', color: '#ca8a04' },
  ],
  markers: [
    { time: 70, label: 'START' }, { time: 170, label: 'L1 开始' },
    { time: 190, label: 'L1 完成' }, { time: 290, label: 'L2 开始' },
    { time: 310, label: 'L2 完成' }, { time: 410, label: 'L3 开始' },
    { time: 430, label: '全部完成', offset: 18 },
  ],
  notes: ['结果：预览均从 05 倒计时；三级游戏时间依次装载 30 s、40 s、50 s；第三级完成后进入 WIN。'],
}));

const score = parseVcd(path.join(results, 'score_ctrl.vcd'));
fs.writeFileSync(path.join(figures, 'sim_score_waveform.svg'), makeWaveSvg({
  title: '计步与评分规则功能仿真',
  subtitle: '一次合法操作扣 1 分并加 1 步；每秒扣 1 分；同周期二者同时成立时累计扣 2 分',
  start: 20, end: 150,
  lanes: [
    { label: 'move_accepted', type: 'digital', data: score.scalarTimeline('move_accepted_i', 20, 150), color: '#2563eb' },
    { label: 'ce_1s', type: 'digital', data: score.scalarTimeline('ce_1s_i', 20, 150), color: '#0891b2' },
    { label: 'level_complete', type: 'digital', data: score.scalarTimeline('level_complete_i', 20, 150), color: '#ea580c' },
    { label: 'restart', type: 'digital', data: score.scalarTimeline('restart_i', 20, 150), color: '#7c3aed' },
    { label: 'steps', type: 'bus', data: combineScore(score, 'steps', 20, 150), fill: '#f0fdf4', color: '#16a34a' },
    { label: 'score', type: 'bus', data: combineScore(score, 'score', 20, 150), fill: '#fff7ed', color: '#f97316' },
  ],
  markers: [
    { time: 50, label: '合法操作' }, { time: 70, label: '1 s' },
    { time: 90, label: '操作 + 1 s' }, { time: 110, label: '关卡完成' },
    { time: 130, label: '重新开始' },
  ],
  notes: ['结果：99 → 98 → 97 → 95；关卡完成周期屏蔽时间扣分；START 将步数/分数恢复为 00/99。'],
}));

const piece = parseVcd(path.join(results, 'piece_core.vcd'));
const pieceEnd = 18660;
const moveTimes = piece.scalarTimeline('move_accepted_o', 0, pieceEnd)
  .filter(([, value]) => value === '1').map(([time]) => time);
const lockTimes = piece.scalarTimeline('lock_accepted_o', 0, pieceEnd)
  .filter(([, value]) => value === '1').map(([time]) => time);
const keyNames = { '0000': 'ROTATE', '0100': 'LEFT', '0110': 'RIGHT', '1001': 'CONFIRM', '1111': 'NONE' };
fs.writeFileSync(path.join(figures, 'sim_piece_action_waveform.svg'), makeWaveSvg({
  title: '拼图片旋转、移动、碰撞与锁定功能仿真',
  subtitle: 'Quartus 功能仿真输出；拼图片动作经过逐像素碰撞扫描后，仅合法候选产生 move_accepted',
  start: 0, end: pieceEnd,
  lanes: [
    { label: 'key_valid', type: 'digital', data: piece.scalarTimeline('key_valid_i', 0, pieceEnd), color: '#7c3aed' },
    { label: 'key_code', type: 'bus', data: piece.busTimeline('key_code_i', 4, 0, pieceEnd), format: v => keyNames[v] || v, fill: '#eff6ff', color: '#2563eb' },
    { label: 'move_accepted', type: 'digital', data: piece.scalarTimeline('move_accepted_o', 0, pieceEnd), color: '#16a34a' },
    { label: 'lock_accepted', type: 'digital', data: piece.scalarTimeline('lock_accepted_o', 0, pieceEnd), color: '#ea580c' },
    { label: 'wrong_confirm', type: 'digital', data: piece.scalarTimeline('wrong_confirm_o', 0, pieceEnd), color: '#dc2626' },
    { label: 'selected_piece', type: 'bus', data: piece.busTimeline('selected_digit_o', 4, 0, pieceEnd), format: v => v === '1111' ? 'NONE' : `P${Number.parseInt(v, 2)}`, fill: '#fdf4ff', color: '#c026d3' },
    { label: 'scan_row', type: 'bus', data: piece.busTimeline('scan_row_i', 3, 0, pieceEnd), format: v => String(Number.parseInt(v, 2)), fill: '#f8fafc', color: '#64748b' },
    { label: 'red_row', type: 'bus', data: piece.busTimeline('red_row_o', 8, 0, pieceEnd), format: v => `0x${Number.parseInt(v, 2).toString(16).padStart(2, '0').toUpperCase()}`, fill: '#fef2f2', color: '#dc2626' },
    { label: 'green_row', type: 'bus', data: piece.busTimeline('green_row_o', 8, 0, pieceEnd), format: v => `0x${Number.parseInt(v, 2).toString(16).padStart(2, '0').toUpperCase()}`, fill: '#f0fdf4', color: '#16a34a' },
  ],
  markers: [
    { time: 85, label: '旋转请求' }, { time: moveTimes[0], label: '旋转接受' },
    { time: 5045, label: '左移越界→拒绝' }, { time: 5245, label: '右移请求' },
    { time: moveTimes[1], label: '右移接受' }, { time: 7145, label: '右移碰撞→拒绝' },
    { time: 9245, label: '目标位确认' }, { time: lockTimes[0], label: '锁定接受', offset: 18 },
  ],
  notes: [
    `结果：合法旋转和右移分别在 ${moveTimes[0]} ns、${moveTimes[1]} ns 产生接受脉冲；边界和碰撞均无接受脉冲。`,
    `确认按串行兼容解集合检查；首次目标位提交后在 ${lockTimes[0]} ns 产生 lock_accepted。此图仅用于开发分析。`,
  ],
  width: 1900,
}));

const layout = parseVcd(path.join(results, 'layout_loader.vcd'));
fs.writeFileSync(path.join(figures, 'sim_random_layout_waveform.svg'), makeWaveSvg({
  title: 'LFSR 随机布局与第三级随机图案功能仿真',
  subtitle: '每次进入 PREVIEW 时锁存一次随机选择；退出预览后选择保持不变',
  start: 20, end: 490,
  lanes: [
    { label: 'state', type: 'bus', data: layout.busTimeline('state_i', 3, 20, 490), format: v => stateNames[v] || v, fill: '#f0fdf4', color: '#16a34a' },
    { label: 'level', type: 'bus', data: layout.busTimeline('level_i', 2, 20, 490), format: v => `L${Number.parseInt(v, 2)}`, fill: '#fff7ed', color: '#f97316' },
    { label: 'layout_no', type: 'bus', data: layout.busTimeline('layout_digit_o', 4, 20, 490), format: v => String(Number.parseInt(v, 2)), fill: '#eff6ff', color: '#2563eb' },
    { label: 'pattern_no', type: 'bus', data: layout.busTimeline('pattern_digit_o', 4, 20, 490), format: v => String(Number.parseInt(v, 2)), fill: '#fdf4ff', color: '#c026d3' },
    { label: 'orientation', type: 'bus', data: layout.busTimeline('orientation_o', 8, 20, 490), format: v => `0x${Number.parseInt(v, 2).toString(16).padStart(2, '0').toUpperCase()}`, fill: '#fefce8', color: '#ca8a04' },
    { label: 'layout_data', type: 'bus', data: layout.busTimeline('layout_o', 24, 20, 490), format: v => `0x${Number.parseInt(v, 2).toString(16).padStart(6, '0').toUpperCase()}`, fill: '#f8fafc', color: '#64748b' },
  ],
  markers: [
    { time: 70, label: 'L1 采样#1' }, { time: 150, label: 'L1 采样#2' },
    { time: 230, label: 'L2 采样' }, { time: 310, label: 'L3 图案2/布局1' },
    { time: 410, label: 'L3 图案2/布局4' }, { time: 450, label: 'L3 图案1/布局2', offset: 18 },
  ],
  notes: [
    '结果：同一级多次预览可得到不同布局；第三级先后出现图案 2 和图案 1，且 orientation 不为 0，验证随机图案与随机初始方向。',
  ],
}));

console.log('Rendered four development SVG waveform figures from Quartus VCD results; these are not raw software screenshots.');
