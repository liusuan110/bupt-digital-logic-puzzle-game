'use strict';

// Raw keypad codes are independent requirements: 2 -> y-1; 8 -> y+1.
// Victory frame input is extracted from the actual top source, not duplicated.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const root = path.resolve(__dirname, '..', '..');
const hash = text => crypto.createHash('sha256').update(text).digest('hex').toUpperCase();
const packageText = fs.readFileSync(path.join(root, 'puzzle_game_pkg.vhd'), 'utf8');
const topText = fs.readFileSync(path.join(root, 'puzzle_game_top.vhd'), 'utf8');
assert(/C_KEY_UP\s*:[^;]*:=\s*x"2"/i.test(packageText), 'raw code 2 must decrease world y');
assert(/C_KEY_DOWN\s*:[^;]*:=\s*x"8"/i.test(packageText), 'raw code 8 must increase world y');
assert(/C_KEY_LEFT\s*:[^;]*:=\s*x"4"/i.test(packageText));
assert(/C_KEY_RIGHT\s*:[^;]*:=\s*x"6"/i.test(packageText));
const originalFrame = '003C4299A581423C';
const reversedFrame = originalFrame.match(/../g).reverse().join('');
const match = topText.match(/constant\s+C_WIN_GREEN\s*:[^;]*:=\s*x"([0-9a-f]{16})"/i);
assert(match, 'top-level victory frame constant not found');
const winFrame = match[1].toUpperCase();
assert.equal(winFrame, reversedFrame, 'WIN must reverse rows without horizontal bit reversal');
assert(/when\s+C_STATE_WIN\s*=>[\s\S]*?green_frame\s*<=\s*C_WIN_GREEN\s*;[\s\S]*?when\s+C_STATE_LOSE/i.test(topText), 'WIN must use tested constant');
const shapes = [
  [[0, 0], [0, 1], [1, 1], [0, 2], [1, 2], [2, 2]],
  [[0, 0], [1, 0], [1, 1]], [[0, 0], [1, 0], [2, 0]],
];
const target = 0x00001C1C1C1C0000n;
function oriented(piece, orientation) {
  let shape = shapes[piece];
  for (let turn = 0; turn < orientation; turn++) {
    const height = Math.max(...shape.map(([, y]) => y)) + 1;
    shape = shape.map(([x, y]) => [height - 1 - y, x]);
  }
  return shape;
}
function cells(piece, pose) { return oriented(piece, pose.orientation).map(([x, y]) => [x + pose.x, y + pose.y]); }
function mask(piece, pose) { return cells(piece, pose).reduce((n, [x, y]) => n | (1n << BigInt(y * 8 + x)), 0n); }
function onBoard(piece, pose) { return cells(piece, pose).every(([x, y]) => x >= 0 && x < 8 && y >= 0 && y < 8); }
function valid(state) {
  let used = 0n;
  for (let piece = 0; piece < state.length; piece++) {
    if (!onBoard(piece, state[piece])) return false;
    const pixels = mask(piece, state[piece]);
    if ((pixels & used) !== 0n) return false;
    used |= pixels;
  }
  return true;
}
const placements = shapes.map((_, piece) => {
  const list = [];
  for (let orientation = 0; orientation < 4; orientation++) for (let y = 0; y < 8; y++) for (let x = 0; x < 8; x++) {
    const pose = { x, y, orientation }; if (onBoard(piece, pose)) list.push(pose);
  }
  return list;
});
const solutions = [];
function cover(piece, used, state) {
  if (piece === shapes.length) {
    if (used === target) solutions.push(state.map(p => ({ ...p })));
    return;
  }
  for (const pose of placements[piece]) {
    const pixels = mask(piece, pose);
    if ((pixels & target) === pixels && (pixels & used) === 0n) cover(piece + 1, used | pixels, [...state, pose]);
  }
}
cover(0, 0n, []); assert.equal(solutions.length, 24, 'independent level-1 labeled covers');
const groups = [];
function scenario(id, entity, declarations) {
  const changes = []; const checks = []; const pulseWindows = []; const cases = []; let now = 25;
  function scalar(symbol, ns, value) { changes.push([ns, `${value}${symbol}`]); }
  function bus(symbol, ns, value, width) { changes.push([ns, `b${BigInt(value).toString(2).padStart(width, '0')} ${symbol}`]); }
  function check(signal, width, expected, label, ns = now + 15) { checks.push({ signal, width, expected, label, ns }); }
  function pulses(signal, startNs, endNs, count, label) { pulseWindows.push({ signal, startNs, endNs, count, label }); }
  function finish() {
    const endNs = Math.floor((now + 40) / 10) * 10; const events = new Map();
    function add(time, line) { if (!events.has(time)) events.set(time, []); events.get(time).push(line); }
    for (let ns = 10; ns <= endNs; ns += 10) add(ns, `${(ns / 10) % 2}!`);
    for (const [time, line] of changes) add(time, line);
    const vcd = '$date\n  2026-10-12\n$end\n$version\n  Focused physical-board UI regression input\n$end\n' +
      '$timescale 1 ns $end\n' + `$scope module ${entity} $end\n` + declarations.map(([decl]) => decl).join('\n') +
      '\n$upscope $end\n$enddefinitions $end\n$dumpvars\n' + declarations.map(([, initial]) => initial).join('\n') +
      '\n$end\n' + [...events].sort(([a], [b]) => a - b).map(([ns, lines]) => `#${ns}\n${lines.join('\n')}`).join('\n') + '\n';
    const directory = path.join(__dirname, id); fs.mkdirSync(directory, { recursive: true });
    fs.writeFileSync(path.join(directory, 'stimulus_board_ui.vcd'), vcd);
    groups.push({ id, entity, checks, pulseWindows, cases, expectedEndNs: endNs, resultFile: `board_ui_${id}.vcd` });
  }
  return { scalar, bus, check, pulses, finish, cases, get now() { return now; }, set now(value) { now = value; } };
}
const core = scenario('core', 'piece_core', [
  ['$var wire 1 ! clk_i $end', '0!'], ['$var wire 1 " reset_n_i $end', '0"'],
  ['$var wire 3 # state_i [2:0] $end', 'b010 #'], ['$var wire 2 $ level_i [1:0] $end', 'b01 $'],
  ['$var wire 1 % key_valid_i $end', '0%'], ['$var wire 4 & key_code_i [3:0] $end', 'b1111 &'],
  ["$var wire 24 ' layout_i [23:0] $end", "b000000000000000000000000 '"],
  ['$var wire 8 ( orientation_i [7:0] $end', 'b00000000 ('], ['$var wire 1 ) pattern_i $end', '0)'],
  ['$var wire 3 * scan_row_i [2:0] $end', 'b000 *'],
]);
function begin(state, label) {
  assert(valid(state), `${label}: invalid fixture`); core.cases.push(label); let positions = 0; let orientations = 0;
  for (let piece = 0; piece < 4; piece++) {
    const pose = state[piece] || { x: 0, y: 0, orientation: 0 };
    positions = positions * 64 + pose.x * 8 + pose.y; orientations = orientations * 4 + pose.orientation;
  }
  core.scalar('"', core.now, 0); core.bus('#', core.now, 2, 3); core.scalar('%', core.now, 0);
  core.bus('&', core.now, 15, 4); core.bus("'", core.now, positions, 24); core.bus('(', core.now, orientations, 8);
  core.now += 40; core.scalar('"', core.now, 1); core.now += 40; core.bus('#', core.now, 3, 3); core.now += 40;
  core.check('selected_digit_o', 4, 15, `${label}: blank initial selection`, core.now - 5);
}
function key(code) {
  const start = core.now; core.scalar('%', start, 1); core.bus('&', start, code, 4);
  core.scalar('%', start + 10, 0); core.bus('&', start + 10, 15, 4); core.now += 20; return start;
}
function scan(state, locked = new Set(), selected = 0, label = '') {
  const red = Array(8).fill(0); const green = Array(8).fill(0);
  for (let piece = 0; piece < state.length; piece++) for (const [x, y] of cells(piece, state[piece])) {
    if (locked.has(piece) || selected !== piece) red[y] |= 1 << x;
    if (locked.has(piece) || selected === piece) green[y] |= 1 << x;
  }
  for (let row = 0; row < 8; row++) {
    core.bus('*', core.now, row, 3); core.check('red_row_o', 8, red[row], `${label}: red row ${row}`);
    core.check('green_row_o', 8, green[row], `${label}: green row ${row}`); core.now += 20;
  }
}
function select() { key(5); core.check('selected_digit_o', 4, 1, 'piece 1 selected'); }
function move(code, accepted, label) {
  const start = key(code); core.now = start + 3000; core.pulses('move_accepted_o', start, core.now, accepted ? 1 : 0, label);
  core.check('wrong_confirm_o', 1, 0, `${label}: movement never fails game`);
}
for (const [code, dy] of [[8, 1], [2, -1]]) {
  let fixture;
  for (const solution of solutions) {
    const initial = solution.map(p => ({ ...p })); initial[0].y -= dy;
    if (valid(initial)) { fixture = { initial, solution }; break; }
  }
  assert(fixture, `missing raw ${code} move-to-lock fixture`);
  begin(fixture.initial, `raw ${code} moves world y ${dy > 0 ? '+1' : '-1'} then locks`);
  select(); scan(fixture.initial, new Set(), 0, 'before vertical move');
  move(code, true, `raw ${code} accepted exactly once`); scan(fixture.solution, new Set(), 0, 'after vertical move');
  const start = key(9); core.now = start + 900;
  core.pulses('lock_accepted_o', start, core.now, 1, 'vertical move target remains a legal solution');
  core.pulses('wrong_confirm_o', start, core.now, 0, 'correct confirmation accepted');
  core.check('selected_digit_o', 4, 15, 'lock clears selection');
  scan(fixture.solution, new Set([0]), null, 'locked yellow pixels'); core.now += 80;
}
let middle = [{ x: 2, y: 2, orientation: 0 }, { x: 6, y: 0, orientation: 0 }, { x: 5, y: 7, orientation: 0 }];
begin(middle, 'vertical round-trip and unchanged left/right'); select(); scan(middle);
for (const [code, dx, dy] of [[8, 0, 1], [2, 0, -1], [4, -1, 0], [6, 1, 0]]) {
  move(code, true, `raw ${code} legal action`); middle = middle.map(p => ({ ...p })); middle[0].x += dx; middle[0].y += dy;
  scan(middle, new Set(), 0, `raw ${code} geometry`);
}
core.now += 80;
for (const [code, y] of [[2, 0], [8, 5]]) {
  const state = [{ x: 0, y, orientation: 0 }, { x: 6, y: 0, orientation: 0 }, { x: 5, y: 7, orientation: 0 }];
  begin(state, `raw ${code} boundary rejected`); select(); move(code, false, 'cannot cross boundary');
  scan(state, new Set(), 0, 'boundary unchanged'); core.now += 80;
}
for (const [code, dy] of [[2, -1], [8, 1]]) {
  let state;
  const pose = { x: 2, y: 2, orientation: 0 };
  for (const other of placements[1]) {
    const proposed = [{ ...pose }, { ...other }, { x: 5, y: 7, orientation: 0 }]; const candidate = { ...pose, y: pose.y + dy };
    if (valid(proposed) && (mask(0, candidate) & mask(1, other)) !== 0n) { state = proposed; break; }
  }
  assert(state, `missing raw ${code} collision fixture`);
  begin(state, `raw ${code} vertical collision rejected`); select(); move(code, false, 'collision emits no move event');
  scan(state, new Set(), 0, 'collision unchanged'); core.now += 80;
}
core.finish();
const matrix = scenario('matrix', 'matrix_driver', [
  ['$var wire 1 ! clk_i $end', '0!'], ['$var wire 1 " reset_n_i $end', '0"'],
  ['$var wire 1 # ce_scan_i $end', '0#'], ['$var wire 1 $ use_row_data_i $end', '0$'],
  ['$var wire 64 % red_frame_i [63:0] $end', `b${'0'.repeat(64)} %`],
  ['$var wire 64 & green_frame_i [63:0] $end', `b${BigInt(`0x${winFrame}`).toString(2).padStart(64, '0')} &`],
  ["$var wire 8 ' row_red_i [7:0] $end", "b00000000 '"], ['$var wire 8 ( row_green_i [7:0] $end', 'b00000000 ('],
]);
matrix.cases.push('actual matrix_driver scans source-extracted victory frame, two complete frames');
matrix.scalar('"', matrix.now, 0); matrix.now += 40; matrix.scalar('"', matrix.now, 1);
const winRows = Array.from({ length: 8 }, (_, row) => Number((BigInt(`0x${winFrame}`) >> BigInt(row * 8)) & 255n));
for (let index = 0; index < 16; index++) {
  const row = index % 8; matrix.now += 20;
  matrix.check('scan_row_o', 3, row, `victory scan row ${index}`, matrix.now - 5);
  matrix.check('row_o', 8, 255 ^ (1 << row), `active-low row ${index}`, matrix.now - 5);
  matrix.check('col_r_o', 8, 0, `victory red off row ${index}`, matrix.now - 5);
  matrix.check('col_g_o', 8, winRows[row], `corrected victory green row ${index}`, matrix.now - 5);
  matrix.scalar('#', matrix.now, 1); matrix.scalar('#', matrix.now + 10, 0);
}
matrix.now += 20; matrix.scalar('$', matrix.now, 1); matrix.bus("'", matrix.now, 0xA5, 8); matrix.bus('(', matrix.now, 0x5A, 8);
matrix.check('col_r_o', 8, 0xA5, 'PLAY row passthrough unchanged'); matrix.check('col_g_o', 8, 0x5A, 'PLAY row passthrough unchanged');
matrix.cases.push('PLAY row passthrough still bypasses WIN frame'); matrix.finish();
const manifest = { schemaVersion: 1, clockHz: 50000000, groups,
  sourceContracts: { rawUpCode: 2, rawDownCode: 8, leftCode: 4, rightCode: 6,
    originalVictoryFrame: originalFrame, correctedVictoryFrame: winFrame, correctedVictoryRowsByScanIndex: winRows,
    packageSha256: hash(packageText), topSha256: hash(topText),
    coreSha256: hash(fs.readFileSync(path.join(root, 'piece_core.vhd'), 'utf8')),
    matrixDriverSha256: hash(fs.readFileSync(path.join(root, 'matrix_driver.vhd'), 'utf8')),
    scope: 'Actual core movement/lock and matrix-driver simulation; WIN top source constant and branch contract. Whole-top WIN transition not simulated.' },
  expectedChecks: groups.reduce((n, g) => n + g.checks.length, 0), expectedPulseWindows: groups.reduce((n, g) => n + g.pulseWindows.length, 0) };
fs.writeFileSync(path.join(__dirname, 'expected_board_ui.json'), `${JSON.stringify(manifest, null, 2)}\n`);
console.log(JSON.stringify({ cases: groups.map(g => ({ id: g.id, cases: g.cases.length, endNs: g.expectedEndNs })),
  expectedChecks: manifest.expectedChecks, expectedPulseWindows: manifest.expectedPulseWindows, victoryRows: winRows }, null, 2));
